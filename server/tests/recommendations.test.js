jest.mock('../src/services/aiClient');
const aiClient = require('../src/services/aiClient');
const { app, request, register, auth, createJob } = require('./helpers');
const { Recommendation } = require('../src/models');

beforeEach(() => jest.resetAllMocks());

function mockRanking() {
  aiClient.matchJobs.mockImplementation(async ({ student, jobs }) => {
    const [first, ...rest] = jobs;
    return {
      results: rest.map((j, i) => ({
        jobId: j.id,
        score: 80 - i,
        compatible: true,
        breakdown: { skills: { score: 1, weight: 0.35, points: 35 } },
        matchedSkills: ['barista'],
        missingSkills: [],
        explanation: ['mock'],
        shifts: [],
      })),
      excluded: first ? [{ jobId: first.id, score: 40, reasons: ['“Saturday Morning”: Clashes with Lab (lab) every Saturday 08:00–10:00'] }] : [],
      weights: { skills: 0.35 },
      engine: 'mock-engine',
      _seenStudent: student,
    };
  });
}

describe('Recommendations', () => {
  test('builds the AI payload from the database and caches the result', async () => {
    const employer = await register('employer');
    const student = await register('student');
    await createJob(employer.token, { title: 'Job A' });
    await createJob(employer.token, { title: 'Job B' });
    await request(app).put('/api/students/me/profile').set(auth(student.token)).send({ skills: ['Barista'], location: { city: 'Pune' }, expectedHourlyRate: 120 });
    await request(app)
      .post('/api/schedule/academic')
      .set(auth(student.token))
      .send({ title: 'Lab', type: 'lab', recurrence: 'weekly', daysOfWeek: [6], startTime: '08:00', endTime: '10:00' });
    mockRanking();

    const res = await request(app).get('/api/recommendations/jobs').set(auth(student.token));
    expect(res.status).toBe(200);
    expect(res.body.data.engine).toBe('mock-engine');
    expect(res.body.data.results).toHaveLength(1);
    expect(res.body.data.results[0].job.title).toBeDefined();
    expect(res.body.data.results[0].distanceKm).toBeLessThan(5); // computed by the backend location service
    expect(res.body.data.results[0].travelSource).toBe('estimate');
    expect(res.body.data.excluded[0].reasons[0]).toMatch(/Clashes/);

    const payload = aiClient.matchJobs.mock.calls[0][0];
    expect(payload.student.skills).toEqual(['barista']);
    expect(payload.student.commitments[0]).toMatchObject({ title: 'Lab', type: 'lab', mandatory: true, daysOfWeek: [6] });
    expect(payload.jobs[0].shifts).toHaveLength(2);
    expect(payload.jobs[0].hourlyWage).toBe(150);

    // Second call is served from the cache
    await request(app).get('/api/recommendations/jobs').set(auth(student.token));
    expect(aiClient.matchJobs).toHaveBeenCalledTimes(1);

    // Profile change invalidates the cache
    await request(app).put('/api/students/me/profile').set(auth(student.token)).send({ headline: 'Updated' });
    expect(await Recommendation.countDocuments()).toBe(0);
    await request(app).get('/api/recommendations/jobs').set(auth(student.token));
    expect(aiClient.matchJobs).toHaveBeenCalledTimes(2);

    // refresh=true forces recomputation
    await request(app).get('/api/recommendations/jobs').query({ refresh: 'true' }).set(auth(student.token));
    expect(aiClient.matchJobs).toHaveBeenCalledTimes(3);
  });

  test('AI service outage returns 503 with a clear message', async () => {
    const student = await register('student');
    jest.requireActual('../src/services/aiClient'); // real client points to a closed port in tests
    const real = jest.requireActual('../src/services/aiClient');
    aiClient.matchJobs.mockImplementation(real.matchJobs);
    const res = await request(app).get('/api/recommendations/jobs').set(auth(student.token));
    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/AI matching service is not reachable/);
  });

  test('single job match returns compatibility details', async () => {
    const employer = await register('employer');
    const student = await register('student');
    const { job } = await createJob(employer.token);
    aiClient.matchJobs.mockResolvedValue({ results: [{ jobId: job.id, score: 66, shifts: [] }], excluded: [], weights: {} });
    const res = await request(app).get(`/api/recommendations/jobs/${job.id}`).set(auth(student.token));
    expect(res.status).toBe(200);
    expect(res.body.data.match).toMatchObject({ score: 66, compatible: true });
  });

  test('employer candidate recommendations hide private details', async () => {
    const employer = await register('employer');
    const student = await register('student', { name: 'Priya Kulkarni' });
    const hidden = await register('student');
    await request(app).put('/api/students/me/profile').set(auth(student.token)).send({ skills: ['barista'], phone: '9999999999', location: { city: 'Pune' } });
    await request(app).put('/api/students/me/profile').set(auth(hidden.token)).send({ skills: ['barista'], visibleToEmployers: false });
    const { job } = await createJob(employer.token);
    aiClient.matchCandidates.mockImplementation(async ({ candidates }) => ({
      results: candidates.map((c) => ({ studentId: c.id, score: 70, compatible: true, shifts: [{ compatible: true }, { compatible: false }] })),
    }));

    const res = await request(app).get(`/api/recommendations/candidates/${job.id}`).set(auth(employer.token));
    expect(res.status).toBe(200);
    expect(res.body.data.candidates).toHaveLength(1); // hidden student excluded
    const c = res.body.data.candidates[0];
    expect(c.displayName).toBe('Priya K.');
    expect(c).not.toHaveProperty('email');
    expect(c).not.toHaveProperty('phone');
    expect(c.compatibleShiftCount).toBe(1);
    const sent = aiClient.matchCandidates.mock.calls[0][0];
    expect(sent.candidates[0]).not.toHaveProperty('email');
  });
});
