jest.mock('../src/services/aiClient');
const aiClient = require('../src/services/aiClient');
const ApiError = require('../src/utils/ApiError');
const { app, request, register, auth, createJob } = require('./helpers');
const { Resume, StudentProfile } = require('../src/models');

const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

beforeEach(() => jest.resetAllMocks());

describe('Resume upload & extraction', () => {
  test('rejects non-PDF files and files that only pretend to be PDFs', async () => {
    const { token } = await register('student');
    const txt = await request(app).post('/api/resumes').set(auth(token)).attach('resume', Buffer.from('hello'), { filename: 'cv.txt', contentType: 'text/plain' });
    expect(txt.status).toBe(400);
    expect(txt.body.error.message).toMatch(/Only PDF/);

    const fake = await request(app).post('/api/resumes').set(auth(token)).attach('resume', Buffer.from('not a pdf'), { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(fake.status).toBe(400);
    expect(fake.body.error.message).toMatch(/not a valid PDF/);

    const none = await request(app).post('/api/resumes').set(auth(token));
    expect(none.status).toBe(400);
  });

  test('rejects files above the size limit', async () => {
    const { token } = await register('student');
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 10, 32)]);
    const res = await request(app).post('/api/resumes').set(auth(token)).attach('resume', big, { filename: 'big.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(413);
  });

  test('valid PDF is stored, parsed by the AI service and linked to the profile', async () => {
    const { token, user } = await register('student');
    aiClient.parseResume.mockResolvedValue({ skills: [{ name: 'python', known: true }], education: [], experience: [], warnings: [] });

    const res = await request(app).post('/api/resumes').set(auth(token)).attach('resume', FAKE_PDF, { filename: 'my cv.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(201);
    expect(res.body.data.resume).toMatchObject({ status: 'parsed', originalName: 'my cv.pdf' });
    expect(res.body.data.resume.parsed.skills[0].name).toBe('python');
    expect(res.body.data.resume.storedPath).toBeUndefined(); // server path is never exposed

    const profile = await StudentProfile.findOne({ user: user.id });
    expect(String(profile.resume)).toBe(res.body.data.resume.id);

    const file = await request(app).get('/api/resumes/me/file').set(auth(token));
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');

    // Student confirms reviewed data
    const confirm = await request(app)
      .put('/api/students/me/profile')
      .set(auth(token))
      .send({ skills: ['python', 'excel'], resumeId: res.body.data.resume.id });
    expect(confirm.status).toBe(200);
    expect((await Resume.findById(res.body.data.resume.id)).confirmedAt).toBeTruthy();
  });

  test('extraction failure keeps the upload and explains manual entry', async () => {
    const { token } = await register('student');
    aiClient.parseResume.mockRejectedValue(ApiError.unavailable('down'));
    const res = await request(app).post('/api/resumes').set(auth(token)).attach('resume', FAKE_PDF, { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(201);
    expect(res.body.data.resume.status).toBe('failed');
    expect(res.body.data.resume.parseError).toMatch(/fill in your profile manually/);

    aiClient.parseResume.mockRejectedValue(ApiError.badRequest('No readable text was found.'));
    const scanned = await request(app).post('/api/resumes').set(auth(token)).attach('resume', FAKE_PDF, { filename: 'scan.pdf', contentType: 'application/pdf' });
    expect(scanned.body.data.resume.parseError).toMatch(/No readable text/);

    const latest = await request(app).get('/api/resumes/me').set(auth(token));
    expect(latest.body.data.resume.originalName).toBe('scan.pdf');
  });

  test('employer can download a resume only for applicants of their own job', async () => {
    aiClient.parseResume.mockResolvedValue({ skills: [] });
    aiClient.matchJobs.mockRejectedValue(new Error('down'));
    const employer = await register('employer');
    const student = await register('student');
    await request(app).post('/api/resumes').set(auth(student.token)).attach('resume', FAKE_PDF, { filename: 'cv.pdf', contentType: 'application/pdf' });
    const { job } = await createJob(employer.token);
    const appId = (await request(app).post('/api/applications').set(auth(student.token)).send({ jobId: job.id })).body.data.application.id;

    const ok = await request(app).get(`/api/applications/${appId}/resume`).set(auth(employer.token));
    expect(ok.status).toBe(200);
    const other = await register('employer');
    expect((await request(app).get(`/api/applications/${appId}/resume`).set(auth(other.token))).status).toBe(403);
  });
});
