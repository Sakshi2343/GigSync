const { app, request, register, auth, createJob, jobBody } = require('./helpers');

describe('Role-based access control', () => {
  test('unauthenticated requests are rejected', async () => {
    for (const path of ['/api/jobs', '/api/students/me/profile', '/api/employers/me/profile', '/api/notifications']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
    }
  });

  test('students cannot use employer-only endpoints', async () => {
    const { token } = await register('student');
    expect((await request(app).post('/api/jobs').set(auth(token)).send(jobBody())).status).toBe(403);
    expect((await request(app).get('/api/jobs/mine').set(auth(token))).status).toBe(403);
    expect((await request(app).get('/api/employers/me/dashboard').set(auth(token))).status).toBe(403);
  });

  test('employers cannot use student-only endpoints', async () => {
    const { token } = await register('employer');
    expect((await request(app).get('/api/students/me/profile').set(auth(token))).status).toBe(403);
    expect((await request(app).get('/api/schedule/academic').set(auth(token))).status).toBe(403);
    expect((await request(app).get('/api/recommendations/jobs').set(auth(token))).status).toBe(403);
    expect((await request(app).post('/api/applications').set(auth(token)).send({ jobId: '0'.repeat(24) })).status).toBe(403);
  });

  test('an employer cannot edit, delete or view applicants of another employer’s job', async () => {
    const owner = await register('employer');
    const other = await register('employer');
    const { job } = await createJob(owner.token);

    const edit = await request(app).put(`/api/jobs/${job.id}`).set(auth(other.token)).send({ title: 'Hacked title' });
    expect(edit.status).toBe(403);
    expect((await request(app).delete(`/api/jobs/${job.id}`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`/api/jobs/${job.id}/applications`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`/api/recommendations/candidates/${job.id}`).set(auth(other.token))).status).toBe(403);
  });

  test('invalid ids give 400 and unknown routes give 404', async () => {
    const { token } = await register('student');
    expect((await request(app).get('/api/jobs/not-an-id').set(auth(token))).status).toBe(400);
    expect((await request(app).get(`/api/jobs/${'a'.repeat(24)}`).set(auth(token))).status).toBe(404);
    expect((await request(app).get('/api/does-not-exist')).status).toBe(404);
  });

  test('malformed JSON gives a clear 400', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/JSON/);
  });
});
