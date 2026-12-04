const { app, request, register, auth } = require('./helpers');

describe('Student & employer profiles', () => {
  test('new student profile starts empty with low completion', async () => {
    const { token } = await register('student');
    const res = await request(app).get('/api/students/me/profile').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.profile.skills).toEqual([]);
    expect(res.body.data.completion.percent).toBe(0);
    expect(res.body.data.completion.missing.length).toBeGreaterThan(5);
  });

  test('student can edit profile; skills are normalised and city is geocoded from the built-in list', async () => {
    const { token } = await register('student');
    const res = await request(app)
      .put('/api/students/me/profile')
      .set(auth(token))
      .send({
        name: 'Renamed Student',
        headline: 'CS student, evening tutor',
        skills: ['Python', ' python ', 'MS Excel', ''],
        education: [{ degree: 'B.Tech', field: 'Computer Science', institution: 'PICT', level: 'bachelor', startYear: 2023, endYear: 2027 }],
        experience: [{ title: 'Tutor', organization: 'Home tuition', startDate: '2025-01', endDate: '2025-06' }],
        preferredCategories: ['tutoring', 'data_entry'],
        location: { city: 'Pune' },
        expectedHourlyRate: 150,
        maxHoursPerWeek: 15,
      });
    expect(res.status).toBe(400); // empty skill string is rejected by validation

    const ok = await request(app)
      .put('/api/students/me/profile')
      .set(auth(token))
      .send({
        name: 'Renamed Student',
        headline: 'CS student, evening tutor',
        skills: ['Python', ' python ', 'MS Excel'],
        education: [{ degree: 'B.Tech', field: 'Computer Science', institution: 'PICT', level: 'bachelor', startYear: 2023, endYear: 2027 }],
        experience: [{ title: 'Tutor', organization: 'Home tuition', startDate: '2025-01', endDate: '2025-06' }],
        preferredCategories: ['tutoring', 'data_entry'],
        location: { city: 'Pune' },
        expectedHourlyRate: 150,
        maxHoursPerWeek: 15,
      });
    expect(ok.status).toBe(200);
    const { profile, completion, user, warnings } = ok.body.data;
    expect(user.name).toBe('Renamed Student');
    expect(profile.skills).toEqual(['python', 'ms excel']);
    expect(profile.coordinates).toEqual({ lat: 18.5204, lng: 73.8567 });
    expect(warnings).toContain('Location set to the city centre (approximate).');
    expect(profile.experienceMonths).toBe(6);
    expect(profile.highestEducationLevel).toBe('bachelor');
    expect(completion.percent).toBe(60); // headline, education, location, categories, pay (skills < 3)
  });

  test('explicit coordinates (browser geolocation) are stored as GeoJSON', async () => {
    const { token } = await register('student');
    const res = await request(app)
      .put('/api/students/me/profile')
      .set(auth(token))
      .send({ location: { address: 'Kothrud', lat: 18.5074, lng: 73.8077 } });
    expect(res.status).toBe(200);
    expect(res.body.data.profile.location.geo).toEqual({ type: 'Point', coordinates: [73.8077, 18.5074] });
  });

  test('unknown location is saved as text with a warning', async () => {
    const { token } = await register('student');
    const res = await request(app).put('/api/students/me/profile').set(auth(token)).send({ location: { city: 'Atlantis' } });
    expect(res.status).toBe(200);
    expect(res.body.data.profile.location.city).toBe('Atlantis');
    expect(res.body.data.profile.coordinates).toBeNull();
    expect(res.body.data.warnings[0]).toMatch(/could not find coordinates/);
  });

  test('invalid profile input is rejected with field details', async () => {
    const { token } = await register('student');
    const res = await request(app)
      .put('/api/students/me/profile')
      .set(auth(token))
      .send({ preferredCategories: ['astronaut'], maxHoursPerWeek: 500, education: [{ degree: '' }] });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['preferredCategories.0', 'maxHoursPerWeek', 'education.0.degree']));
  });

  test('employer can view and update company profile', async () => {
    const { token } = await register('employer', { companyName: 'Chai Point' });
    const get = await request(app).get('/api/employers/me/profile').set(auth(token));
    expect(get.body.data.profile.companyName).toBe('Chai Point');

    const res = await request(app)
      .put('/api/employers/me/profile')
      .set(auth(token))
      .send({ industry: 'Food & Beverage', website: 'https://chai.example.com', location: { city: 'Bangalore' }, companySize: '11-50' });
    expect(res.status).toBe(200);
    expect(res.body.data.profile.industry).toBe('Food & Beverage');
    expect(res.body.data.profile.location.city).toBe('Bangalore');
    expect(res.body.data.profile.coordinates.lat).toBeCloseTo(12.97, 1);

    const bad = await request(app).put('/api/employers/me/profile').set(auth(token)).send({ website: 'not a url' });
    expect(bad.status).toBe(400);
  });
});
