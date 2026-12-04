const { app, request, register, auth, createJob, jobBody } = require('./helpers');
const { Job, Shift, Application, SavedJob, Notification } = require('../src/models');

describe('Jobs & shifts', () => {
  test('employer posts a job with shifts; skills are normalised', async () => {
    const { token } = await register('employer');
    const data = await createJob(token);
    expect(data.job.requiredSkills).toEqual(['barista', 'customer service']);
    expect(data.shifts).toHaveLength(2);
    expect(data.shifts[0]).toMatchObject({ title: 'Saturday Morning', daysOfWeek: [6], weeklyHours: 5, spotsLeft: 2 });
  });

  test('job validation: hourly job needs a wage, non-remote job needs a location, shift times must be valid', async () => {
    const { token } = await register('employer');
    const noWage = await request(app).post('/api/jobs').set(auth(token)).send(jobBody({ hourlyWage: undefined }));
    expect(noWage.status).toBe(400);
    expect(noWage.body.error.message).toMatch(/Hourly wage/);

    const noLocation = await request(app).post('/api/jobs').set(auth(token)).send(jobBody({ location: undefined }));
    expect(noLocation.status).toBe(400);

    const badShift = await request(app)
      .post('/api/jobs')
      .set(auth(token))
      .send(jobBody({ shifts: [{ recurrence: 'weekly', daysOfWeek: [], startTime: '9:00', endTime: '10:00' }] }));
    expect(badShift.status).toBe(400);
    expect(await Job.countDocuments()).toBe(0); // nothing half-created
  });

  test('remote monthly job without location is allowed', async () => {
    const { token } = await register('employer');
    const res = await request(app)
      .post('/api/jobs')
      .set(auth(token))
      .send(jobBody({ isRemote: true, location: undefined, payType: 'monthly', hourlyWage: undefined, monthlySalary: 8000, shifts: [] }));
    expect(res.status).toBe(201);
    expect(res.body.data.job.isRemote).toBe(true);
  });

  test('employer adds, edits and deletes shifts; capacity cannot drop below assigned students', async () => {
    const { token } = await register('employer');
    const { job } = await createJob(token, { shifts: [] });
    const add = await request(app)
      .post(`/api/jobs/${job.id}/shifts`)
      .set(auth(token))
      .send({ title: 'Late night', recurrence: 'weekly', daysOfWeek: [5], startTime: '22:00', endTime: '02:00', capacity: 2 });
    expect(add.status).toBe(201);
    expect(add.body.data.shift.weeklyHours).toBe(4); // crosses midnight

    const shiftId = add.body.data.shift.id;
    await Shift.updateOne({ _id: shiftId }, { $push: { assignedStudents: { $each: [job.employer, job.employer] } } });
    const shrink = await request(app)
      .put(`/api/shifts/${shiftId}`)
      .set(auth(token))
      .send({ recurrence: 'weekly', daysOfWeek: [5], startTime: '22:00', endTime: '02:00', capacity: 1 });
    expect(shrink.status).toBe(400);

    const del = await request(app).delete(`/api/shifts/${shiftId}`).set(auth(token));
    expect(del.status).toBe(200);
    expect(await Shift.countDocuments({ job: job.id })).toBe(0);
  });

  test('job update and delete (delete cascades and notifies applicants)', async () => {
    const employer = await register('employer');
    const student = await register('student');
    const { job } = await createJob(employer.token);

    const upd = await request(app).put(`/api/jobs/${job.id}`).set(auth(employer.token)).send({ title: 'Weekend Barista (Updated)', status: 'closed' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.job.title).toBe('Weekend Barista (Updated)');
    expect(upd.body.data.job.payType).toBe('hourly'); // untouched fields keep their values

    await Application.create({ job: job.id, student: student.user.id, employer: employer.user.id });
    await SavedJob.create({ job: job.id, student: student.user.id });
    const del = await request(app).delete(`/api/jobs/${job.id}`).set(auth(employer.token));
    expect(del.status).toBe(200);
    expect(await Job.countDocuments()).toBe(0);
    expect(await Shift.countDocuments()).toBe(0);
    expect(await Application.countDocuments()).toBe(0);
    expect(await SavedJob.countDocuments()).toBe(0);
    expect(await Notification.countDocuments({ user: student.user.id, type: 'job_removed' })).toBe(1);
  });

  test('job details include company and shifts; employer owner sees assignments', async () => {
    const employer = await register('employer', { companyName: 'Brew Lab' });
    const student = await register('student');
    const { job } = await createJob(employer.token);

    const asStudent = await request(app).get(`/api/jobs/${job.id}`).set(auth(student.token));
    expect(asStudent.status).toBe(200);
    expect(asStudent.body.data.job.company.name).toBe('Brew Lab');
    expect(asStudent.body.data.job.isOwner).toBe(false);
    expect(asStudent.body.data.saved).toBe(false);
    expect(asStudent.body.data.shifts[0].assignedStudents).toBeUndefined();

    const asOwner = await request(app).get(`/api/jobs/${job.id}`).set(auth(employer.token));
    expect(asOwner.body.data.job.isOwner).toBe(true);
    expect(asOwner.body.data.shifts[0].assignedStudents).toEqual([]);
  });
});

describe('Job search & filtering', () => {
  let studentToken;

  beforeEach(async () => {
    const employer = await register('employer');
    studentToken = (await register('student')).token;
    // FC Road, Pune
    await createJob(employer.token, { title: 'Weekend Barista', hourlyWage: 150 });
    // Hinjewadi, ~13 km away
    await createJob(employer.token, {
      title: 'Python Data Entry Assistant',
      description: 'Clean spreadsheets and enter records using Excel and simple Python scripts.',
      category: 'data_entry',
      requiredSkills: ['Excel', 'Python'],
      hourlyWage: 220,
      location: { city: 'Pune', address: 'Hinjewadi', lat: 18.5913, lng: 73.7389 },
      shifts: [{ title: 'Evenings', recurrence: 'weekly', daysOfWeek: [2, 4], startTime: '18:00', endTime: '21:00' }],
    });
    // Mumbai, ~120 km away
    await createJob(employer.token, {
      title: 'Maths Tutor',
      description: 'Teach mathematics to class 10 students after school hours in Andheri.',
      category: 'tutoring',
      requiredSkills: ['Mathematics'],
      hourlyWage: 300,
      location: { city: 'Mumbai', lat: 19.1136, lng: 72.8697 },
      shifts: [{ title: 'Sunday', recurrence: 'weekly', daysOfWeek: [0], startTime: '10:00', endTime: '13:00' }],
    });
    // Remote
    await createJob(employer.token, {
      title: 'Remote Content Writer',
      description: 'Write blog articles about student life and campus events, fully remote.',
      category: 'content_writing',
      requiredSkills: ['Content Writing'],
      hourlyWage: 180,
      isRemote: true,
      location: undefined,
      shifts: [],
    });
  });

  const search = (query) => request(app).get('/api/jobs').query(query).set(auth(studentToken));

  test('lists open jobs with pagination info', async () => {
    const res = await search({});
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(4);
    expect(res.body.data.items[0]).toHaveProperty('shifts');
  });

  test('filters by category, minimum wage, skills and remote', async () => {
    expect((await search({ category: 'tutoring' })).body.data.items.map((j) => j.title)).toEqual(['Maths Tutor']);
    expect((await search({ minWage: 200 })).body.data.total).toBe(2);
    expect((await search({ skills: 'python,excel' })).body.data.items[0].title).toBe('Python Data Entry Assistant');
    expect((await search({ remote: 'true' })).body.data.items.map((j) => j.title)).toEqual(['Remote Content Writer']);
    expect((await search({ city: 'mum' })).body.data.items.map((j) => j.title)).toEqual(['Maths Tutor']);
  });

  test('text search', async () => {
    const res = await search({ q: 'spreadsheets' });
    expect(res.body.data.items.map((j) => j.title)).toEqual(['Python Data Entry Assistant']);
  });

  test('filter by working day', async () => {
    const res = await search({ day: 0 });
    expect(res.body.data.items.map((j) => j.title)).toEqual(['Maths Tutor']);
  });

  test('location-based search: distance filter, sort by distance, labelled estimates', async () => {
    const res = await search({ lat: 18.5204, lng: 73.8567, maxDistanceKm: 20, sort: 'distance' });
    expect(res.status).toBe(200);
    const titles = res.body.data.items.map((j) => j.title);
    expect(titles).toEqual(['Weekend Barista', 'Python Data Entry Assistant', 'Remote Content Writer']);
    const first = res.body.data.items[0];
    expect(first.distanceKm).toBeLessThan(3);
    expect(first.travelSource).toBe('estimate');
    expect(res.body.data.items[1].distanceKm).toBeGreaterThan(10);
    expect(res.body.data.locationProvider).toBe('estimate');
  });

  test('distance filter without any location gives a helpful error', async () => {
    const res = await search({ maxDistanceKm: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/location/);
  });

  test('invalid filters are rejected', async () => {
    expect((await search({ category: 'astronaut' })).status).toBe(400);
    expect((await search({ day: 9 })).status).toBe(400);
  });
});
