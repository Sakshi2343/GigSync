jest.mock('../src/services/aiClient');
const aiClient = require('../src/services/aiClient');
const { app, request, register, auth, createJob, nextDate } = require('./helpers');
const { Shift, Notification, Application } = require('../src/models');

async function setup() {
  const employer = await register('employer');
  const student = await register('student');
  const { job, shifts } = await createJob(employer.token);
  const [saturday, weekday] = shifts; // Saturday 08-13 (capacity 2), Mon/Wed 12-15 (capacity 1)
  return { employer, student, job, saturday, weekday };
}

beforeEach(() => {
  jest.resetAllMocks();
  aiClient.matchJobs.mockImplementation(async ({ jobs }) => ({
    results: jobs.map((j) => ({ jobId: j.id, score: 77, breakdown: {}, matchedSkills: [], missingSkills: [], explanation: [], shifts: [] })),
    excluded: [],
    weights: {},
    engine: 'mock',
  }));
  aiClient.matchCandidates.mockImplementation(async ({ candidates }) => ({
    results: candidates.map((c, i) => ({ studentId: c.id, score: 90 - i, compatible: true, breakdown: {}, matchedSkills: [], missingSkills: [], explanation: ['mock'], shifts: [] })),
  }));
});

describe('Application workflow', () => {
  test('student applies with a match score snapshot and the employer is notified', async () => {
    const { employer, student, job, saturday } = await setup();
    const res = await request(app)
      .post('/api/applications')
      .set(auth(student.token))
      .send({ jobId: job.id, shiftIds: [saturday.id], coverLetter: 'I love coffee.' });
    expect(res.status).toBe(201);
    expect(res.body.data.application).toMatchObject({ status: 'applied', matchScore: 77 });

    const dup = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id });
    expect(dup.status).toBe(409);

    const notes = await Notification.find({ user: employer.user.id });
    expect(notes[0].type).toBe('application_received');
    expect(notes[0].message).toMatch(/77\/100/);
  });

  test('application still works when the AI service is down (score is null)', async () => {
    const { student, job } = await setup();
    aiClient.matchJobs.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    const res = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id });
    expect(res.status).toBe(201);
    expect(res.body.data.application.matchScore).toBeNull();
  });

  test('requesting a shift that clashes with a class is blocked', async () => {
    const { student, job, weekday } = await setup();
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(student.token))
      .send({ title: 'Compiler Design', recurrence: 'weekly', daysOfWeek: [3], startTime: '11:00', endTime: '13:00' });

    const res = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [weekday.id] });
    expect(res.status).toBe(409);
    expect(res.body.error.details[0].conflicts[0].withTitle).toBe('Compiler Design');
  });

  test('shift ids from another job are rejected; closed jobs cannot be applied to', async () => {
    const { employer, student, job } = await setup();
    const other = await createJob(employer.token, { title: 'Other job' });
    const res = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [other.shifts[0].id] });
    expect(res.status).toBe(400);

    await request(app).put(`/api/jobs/${job.id}`).set(auth(employer.token)).send({ status: 'closed' });
    const closed = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id });
    expect(closed.status).toBe(400);
  });

  test('full flow: shortlist -> offer -> accept assigns shifts; earnings reflect it', async () => {
    const { employer, student, job, saturday } = await setup();
    const applied = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] });
    const appId = applied.body.data.application.id;

    // Employer sees ranked applicants
    const list = await request(app).get(`/api/jobs/${job.id}/applications`).set(auth(employer.token));
    expect(list.status).toBe(200);
    expect(list.body.data.applications[0]).toMatchObject({ id: appId, matchScore: 90, scoreSource: 'live' });
    expect(list.body.data.applications[0].compatibleShiftIds).toEqual(expect.arrayContaining([saturday.id]));
    expect(list.body.data.applications[0].student.email).toBe(student.user.email);

    const shortlist = await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'shortlisted' });
    expect(shortlist.status).toBe(200);

    const invalid = await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'hired' });
    expect(invalid.status).toBe(400); // employers cannot set "hired" directly

    const offer = await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set(auth(employer.token))
      .send({ status: 'offered', note: 'Welcome aboard!' });
    expect(offer.status).toBe(200);
    expect(offer.body.data.application.offeredShifts).toEqual([saturday.id]); // defaults to requested shifts

    const studentNotes = await Notification.find({ user: student.user.id, type: 'application_status' }).sort({ createdAt: 1 });
    expect(studentNotes.map((n) => n.title)).toEqual([expect.stringMatching(/shortlisted/), expect.stringMatching(/offer/)]);

    const accept = await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });
    expect(accept.status).toBe(200);
    expect(accept.body.data.application.status).toBe('hired');
    const shift = await Shift.findById(saturday.id);
    expect(shift.assignedStudents.map(String)).toEqual([student.user.id]);

    const mine = await request(app).get('/api/shifts/mine').set(auth(student.token));
    expect(mine.body.data.shifts).toHaveLength(1);
    expect(mine.body.data.upcoming.length).toBeGreaterThanOrEqual(2); // next two Saturdays

    const earnings = await request(app).get('/api/earnings/summary').set(auth(student.token));
    expect(earnings.status).toBe(200);
    expect(earnings.body.data.typical).toEqual({ weeklyHours: 5, weeklyEarnings: 750, monthlyEarnings: 3250 });
    expect(earnings.body.data.byJob[0].hourlyRate).toBe(150);

    const myApps = await request(app).get('/api/applications/mine').set(auth(student.token));
    expect(myApps.body.data.applications[0].status).toBe('hired');
    expect(myApps.body.data.applications[0].statusHistory.map((h) => h.status)).toEqual(['applied', 'shortlisted', 'offered', 'hired']);
  });

  test('accepting an offer re-checks conflicts added after the offer', async () => {
    const { employer, student, job, saturday } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });

    // Student adds a weekly Saturday lab that clashes
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(student.token))
      .send({ title: 'Saturday Lab', type: 'lab', recurrence: 'weekly', daysOfWeek: [6], startTime: '09:00', endTime: '11:00' });

    const accept = await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });
    expect(accept.status).toBe(409);
    expect(await Shift.countDocuments({ assignedStudents: student.user.id })).toBe(0);
  });

  test('a full shift cannot be accepted', async () => {
    const { employer, student, job, weekday } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [weekday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });
    await Shift.updateOne({ _id: weekday.id }, { $push: { assignedStudents: employer.user.id } }); // capacity 1 now taken
    const accept = await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });
    expect(accept.status).toBe(409);
  });

  test('student declines an offer; withdrawing a hired application releases shifts', async () => {
    const { employer, student, job, saturday } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });
    await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });

    const withdraw = await request(app).patch(`/api/applications/${appId}/withdraw`).set(auth(student.token));
    expect(withdraw.status).toBe(200);
    expect((await Shift.findById(saturday.id)).assignedStudents).toHaveLength(0);
    expect((await request(app).patch(`/api/applications/${appId}/withdraw`).set(auth(student.token))).status).toBe(400);

    const student2 = await register('student');
    const app2 = (await request(app).post('/api/applications').set(auth(student2.token)).send({ jobId: job.id, shiftIds: [saturday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${app2}/status`).set(auth(employer.token)).send({ status: 'offered' });
    const decline = await request(app).post(`/api/applications/${app2}/respond`).set(auth(student2.token)).send({ accept: false });
    expect(decline.body.data.application.status).toBe('declined');
  });

  test('employer filters applicants by skill and shift compatibility; AI outage falls back to snapshot', async () => {
    const { employer, student, job, weekday } = await setup();
    const student2 = await register('student');
    await request(app).put('/api/students/me/profile').set(auth(student.token)).send({ skills: ['barista'] });
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(student2.token))
      .send({ title: 'Lecture', recurrence: 'weekly', daysOfWeek: [1], startTime: '12:00', endTime: '13:00' });
    await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id });
    await request(app).post('/api/applications').set(auth(student2.token)).send({ jobId: job.id });

    const bySkill = await request(app).get(`/api/jobs/${job.id}/applications`).query({ skill: 'barista' }).set(auth(employer.token));
    expect(bySkill.body.data.applications.map((a) => a.student.id)).toEqual([student.user.id]);

    const byShift = await request(app).get(`/api/jobs/${job.id}/applications`).query({ shiftId: weekday.id }).set(auth(employer.token));
    expect(byShift.body.data.applications.map((a) => a.student.id)).toEqual([student.user.id]);

    aiClient.matchCandidates.mockRejectedValue(new Error('down'));
    const fallback = await request(app).get(`/api/jobs/${job.id}/applications`).set(auth(employer.token));
    expect(fallback.body.data.aiUnavailable).toBe(true);
    expect(fallback.body.data.applications[0].scoreSource).toBe('snapshot');
  });

  test('students cannot act on other students’ applications; employers only on their own jobs', async () => {
    const { employer, student, job } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id })).body.data.application.id;
    const stranger = await register('student');
    expect((await request(app).patch(`/api/applications/${appId}/withdraw`).set(auth(stranger.token))).status).toBe(404);
    const otherEmployer = await register('employer');
    expect((await request(app).patch(`/api/applications/${appId}/status`).set(auth(otherEmployer.token)).send({ status: 'rejected' })).status).toBe(403);
    expect((await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'rejected' })).status).toBe(200);
    expect(await Application.countDocuments({ status: 'rejected' })).toBe(1);
  });

  test('student drops an accepted shift and the employer is notified', async () => {
    const { employer, student, job, saturday } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });
    await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });

    const drop = await request(app).post(`/api/shifts/${saturday.id}/drop`).set(auth(student.token));
    expect(drop.status).toBe(200);
    expect(await Notification.countDocuments({ user: employer.user.id, type: 'shift_dropped' })).toBe(1);
    expect((await request(app).post(`/api/shifts/${saturday.id}/drop`).set(auth(student.token))).status).toBe(404);
  });

  test('schedule conflicts endpoint flags exam dates on accepted weekly shifts', async () => {
    const { employer, student, job, saturday } = await setup();
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] })).body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });
    await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true });

    const examDate = nextDate(6, 1);
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(student.token))
      .send({ title: 'Maths Exam', type: 'exam', recurrence: 'once', date: examDate, startTime: '10:00', endTime: '12:00' });

    const res = await request(app).get('/api/schedule/conflicts').set(auth(student.token));
    expect(res.body.data.conflicts[0]).toMatchObject({ shiftId: saturday.id, compatible: true, blockedDates: [examDate] });

    const week = await request(app).get('/api/schedule/week').query({ start: examDate }).set(auth(student.token));
    const shiftEvent = week.body.data.events.find((e) => e.source === 'shift' && e.date === examDate);
    expect(shiftEvent.conflict).toBe(true);
  });
});

describe('earnings and exam dates', () => {
  test('a shift date that clashes with a later exam is left out of the earnings estimate', async () => {
    const { employer, student, job, saturday } = await setup();
    const applied = await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id, shiftIds: [saturday.id] });
    const appId = applied.body.data.application.id;
    await request(app).patch(`/api/applications/${appId}/status`).set(auth(employer.token)).send({ status: 'offered' });
    expect((await request(app).post(`/api/applications/${appId}/respond`).set(auth(student.token)).send({ accept: true })).status).toBe(200);

    const examDay = nextDate(6, 2); // a Saturday two weeks ahead (the shift runs Saturdays 08:00-13:00)
    const exam = await request(app)
      .post('/api/schedule/academic')
      .set(auth(student.token))
      .send({ title: 'Statistics exam', type: 'exam', recurrence: 'once', date: examDay, startTime: '09:00', endTime: '11:00' });
    expect(exam.status).toBe(201);

    const res = await request(app).get('/api/earnings/summary').set(auth(student.token));
    expect(res.status).toBe(200);
    expect(res.body.data.skippedDates).toEqual([examDay]);
    const examWeek = res.body.data.weeks.find((w) => w.weekStart <= examDay && examDay <= addDaysStr(w.weekStart, 6));
    expect(examWeek).toMatchObject({ hours: 0, earnings: 0 });
    // Other weeks still include the Saturday shift (5 h x 150).
    expect(res.body.data.weeks.filter((w) => w.earnings === 750).length).toBeGreaterThanOrEqual(5);
    // The "typical week" is unchanged: the exam is a one-off.
    expect(res.body.data.typical.weeklyEarnings).toBe(750);
  });
});

function addDaysStr(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
