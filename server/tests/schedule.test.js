const { app, request, register, auth, nextDate } = require('./helpers');
const { findOverlaps, checkShift, expandWeek, countOccurrences } = require('../src/services/scheduleService');

const REF = '2026-12-01'; // 2026-12-07 is a Monday
const weekly = (days, startTime, endTime, extra = {}) => ({ recurrence: 'weekly', daysOfWeek: days, startTime, endTime, ...extra });
const once = (date, startTime, endTime, extra = {}) => ({ recurrence: 'once', date, startTime, endTime, ...extra });
const commit = (block, extra) => ({ title: 'Commitment', type: 'class', mandatory: true, block, ...extra });

describe('Schedule conflict engine (unit)', () => {
  test('weekly blocks overlap only on the same day and overlapping times', () => {
    expect(findOverlaps(weekly([1], '10:00', '12:00'), weekly([1, 3], '11:00', '13:00'), REF)).toHaveLength(1);
    expect(findOverlaps(weekly([1], '10:00', '12:00'), weekly([1], '12:00', '14:00'), REF)).toHaveLength(0);
    expect(findOverlaps(weekly([1], '10:00', '12:00'), weekly([2], '10:00', '12:00'), REF)).toHaveLength(0);
  });

  test('overnight shift clashes with an early class the next day', () => {
    const o = findOverlaps(weekly([5], '22:00', '02:00'), weekly([6], '01:00', '03:00'), REF);
    expect(o[0]).toMatchObject({ dow: 6, recurring: true });
  });

  test('class clash makes a weekly shift incompatible', () => {
    const r = checkShift(weekly([1, 3], '16:00', '20:00'), [commit(weekly([3], '15:00', '17:00'), { title: 'Physics Lab', type: 'lab' })], { fromDate: REF });
    expect(r.compatible).toBe(false);
    expect(r.conflicts[0]).toMatchObject({ withTitle: 'Physics Lab', withType: 'lab' });
    expect(r.conflicts[0].when).toMatch(/Wednesday/);
  });

  test('exam only blocks one date of a weekly shift but blocks a one-off shift', () => {
    const exam = commit(once('2026-12-07', '09:00', '12:00'), { title: 'DBMS', type: 'exam' });
    const weeklyResult = checkShift(weekly([1], '10:00', '14:00'), [exam], { fromDate: REF });
    expect(weeklyResult.compatible).toBe(true);
    expect(weeklyResult.blockedDates).toEqual(['2026-12-07']);
    expect(checkShift(once('2026-12-07', '10:00', '14:00'), [exam], { fromDate: REF }).compatible).toBe(false);
  });

  test('unavailable periods are hard; optional entries only warn; expired classes are ignored', () => {
    const trip = commit(once('2026-12-11', '00:00', '23:59', { endDate: '2026-12-13' }), { type: 'unavailable', mandatory: false });
    expect(checkShift(once('2026-12-12', '10:00', '14:00'), [trip], { fromDate: REF }).compatible).toBe(false);

    const club = commit(weekly([2], '19:00', '20:00'), { type: 'other', mandatory: false });
    const r = checkShift(weekly([2], '18:00', '20:00'), [club], { fromDate: REF });
    expect(r.compatible).toBe(true);
    expect(r.warnings).toHaveLength(1);

    const old = commit(weekly([1], '10:00', '12:00', { validUntil: '2026-05-30' }));
    expect(checkShift(weekly([1], '10:00', '12:00'), [old], { fromDate: REF }).compatible).toBe(true);
  });

  test('expandWeek and countOccurrences', () => {
    const events = expandWeek([{ block: weekly([1, 3], '18:00', '20:00'), meta: { title: 'Shift' } }], '2026-12-07');
    expect(events.map((e) => e.date)).toEqual(['2026-12-07', '2026-12-09']);
    expect(events[0].hours).toBe(2);
    expect(countOccurrences(weekly([6], '10:00', '14:00'), '2026-12-01', '2026-12-31')).toBe(4);
    expect(countOccurrences(once('2026-12-12', '10:00', '14:00', { endDate: '2026-12-14' }), '2026-12-01', '2026-12-31')).toBe(3);
  });
});

describe('Schedule API', () => {
  test('student manages academic timetable and availability', async () => {
    const { token } = await register('student');
    const create = await request(app)
      .post('/api/schedule/academic')
      .set(auth(token))
      .send({ title: 'Data Structures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 3, 5], startTime: '09:00', endTime: '11:00', location: 'Room 204' });
    expect(create.status).toBe(201);
    const id = create.body.data.item._id;

    const bad = await request(app)
      .post('/api/schedule/academic')
      .set(auth(token))
      .send({ title: 'Broken', recurrence: 'once', startTime: '09:00', endTime: '11:00' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details[0].field).toBe('date');

    const upd = await request(app)
      .put(`/api/schedule/academic/${id}`)
      .set(auth(token))
      .send({ title: 'Data Structures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 3], startTime: '09:00', endTime: '10:30' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.item.daysOfWeek).toEqual([1, 3]);
    expect(upd.body.data.item.location).toBeUndefined(); // full replace clears omitted optional fields

    const avail = await request(app)
      .post('/api/schedule/availability')
      .set(auth(token))
      .send({ kind: 'available', recurrence: 'weekly', daysOfWeek: [0, 6], startTime: '09:00', endTime: '18:00' });
    expect(avail.status).toBe(201);

    const list = await request(app).get('/api/schedule/academic').set(auth(token));
    expect(list.body.data.items).toHaveLength(1);

    const other = await register('student');
    expect((await request(app).delete(`/api/schedule/academic/${id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).delete(`/api/schedule/academic/${id}`).set(auth(token))).status).toBe(200);
  });

  test('week view returns expanded events', async () => {
    const { token } = await register('student');
    const monday = nextDate(1);
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(token))
      .send({ title: 'OS Lecture', recurrence: 'weekly', daysOfWeek: [1, 2], startTime: '10:00', endTime: '12:00' });
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(token))
      .send({ title: 'OS Exam', type: 'exam', recurrence: 'once', date: monday, startTime: '14:00', endTime: '17:00' });

    const res = await request(app).get('/api/schedule/week').query({ start: monday }).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.weekStart).toBe(monday);
    const titles = res.body.data.events.map((e) => `${e.date} ${e.title}`);
    expect(titles).toEqual(expect.arrayContaining([`${monday} OS Lecture`, `${monday} OS Exam`]));
    expect(res.body.data.totals.classHours).toBe(7);
  });
});
