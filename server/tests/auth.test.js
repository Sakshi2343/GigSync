const { app, request, register, auth } = require('./helpers');
const User = require('../src/models/User');
const StudentProfile = require('../src/models/StudentProfile');
const EmployerProfile = require('../src/models/EmployerProfile');

describe('Authentication', () => {
  test('student registration creates user + empty profile and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha Patel', email: 'Asha@Example.com', password: 'Secret123', role: 'student' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ name: 'Asha Patel', email: 'asha@example.com', role: 'student' });
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const user = await User.findOne({ email: 'asha@example.com' }).select('+passwordHash');
    expect(user.passwordHash).not.toBe('Secret123'); // stored hashed
    expect(user.passwordHash.startsWith('$2')).toBe(true); // bcrypt format
    expect(await StudentProfile.countDocuments({ user: user._id })).toBe(1);
  });

  test('employer registration requires a company name and creates an employer profile', async () => {
    const missing = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Raj Shop', email: 'raj@shop.com', password: 'Secret123', role: 'employer' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].field).toBe('companyName');

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Raj Shop', email: 'raj@shop.com', password: 'Secret123', role: 'employer', companyName: 'Raj Stores' });
    expect(res.status).toBe(201);
    const profile = await EmployerProfile.findOne({ user: res.body.data.user.id });
    expect(profile.companyName).toBe('Raj Stores');
  });

  test('rejects duplicate emails, weak passwords, bad emails and unknown roles', async () => {
    await register('student', { email: 'dup@test.com' });
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Dup', email: 'DUP@test.com', password: 'Secret123', role: 'student' });
    expect(dup.status).toBe(409);

    const weak = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Weak', email: 'weak@test.com', password: 'short', role: 'student' });
    expect(weak.status).toBe(400);

    const badEmail = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bad', email: 'not-an-email', password: 'Secret123', role: 'student' });
    expect(badEmail.status).toBe(400);

    const badRole = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Admin', email: 'admin@test.com', password: 'Secret123', role: 'admin' });
    expect(badRole.status).toBe(400);
  });

  test('login works with correct credentials and fails with a generic message otherwise', async () => {
    const { user, password } = await register('employer');
    const ok = await request(app).post('/api/auth/login').send({ email: user.email, password });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.role).toBe('employer');

    const wrong = await request(app).post('/api/auth/login').send({ email: user.email, password: 'Wrong1234' });
    expect(wrong.status).toBe(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'Wrong1234' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  test('NoSQL operator injection in login is rejected', async () => {
    await register('student');
    const res = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });

  test('/auth/me requires a valid token', async () => {
    const { token, user } = await register('student');
    const me = await request(app).get('/api/auth/me').set(auth(token));
    expect(me.status).toBe(200);
    expect(me.body.data.user.id).toBe(user.id);

    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth('garbage.token.here'))).status).toBe(401);
  });

  test('change password', async () => {
    const { token, user } = await register('student');
    const bad = await request(app).patch('/api/auth/password').set(auth(token)).send({ currentPassword: 'nope', newPassword: 'NewPass123' });
    expect(bad.status).toBe(400);
    const good = await request(app).patch('/api/auth/password').set(auth(token)).send({ currentPassword: 'Passw0rd!', newPassword: 'NewPass123' });
    expect(good.status).toBe(200);
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'NewPass123' });
    expect(login.status).toBe(200);
  });
});
