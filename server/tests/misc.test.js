const { app, request, register, auth, createJob } = require('./helpers');
const location = require('../src/services/locationService');
const earnings = require('../src/services/earningsService');
const config = require('../src/config/env');
const { Notification } = require('../src/models');

describe('Location service', () => {
  test('haversine distance Pune -> Mumbai is about 120 km', () => {
    const km = location.haversineKm({ lat: 18.5204, lng: 73.8567 }, { lat: 19.076, lng: 72.8777 });
    expect(km).toBeGreaterThan(115);
    expect(km).toBeLessThan(125);
  });

  test('travel estimate uses the average city speed and is labelled', () => {
    const t = location.estimateTravel({ lat: 18.5204, lng: 73.8567 }, { lat: 18.5913, lng: 73.7389 });
    expect(t.source).toBe('estimate');
    expect(t.travelMinutes).toBe(Math.round((t.distanceKm / config.avgCitySpeedKmh) * 60));
  });

  test('city lookup prefers the longest name and supports aliases', () => {
    expect(location.findCity('Vashi, Navi Mumbai').name).toBe('Navi Mumbai');
    expect(location.findCity('Koramangala, Bangalore').name).toBe('Bengaluru');
    expect(location.findCity('Nowhere town')).toBeNull();
  });

  test('Google Routes API responses are parsed when a key is configured (fetch mocked)', async () => {
    const originalKey = config.googleMapsApiKey;
    const originalFetch = global.fetch;
    config.googleMapsApiKey = 'test-key';
    global.fetch = jest.fn(async (url, opts) => {
      expect(String(url)).toContain('computeRouteMatrix');
      expect(opts.headers['X-Goog-Api-Key']).toBe('test-key');
      return {
        ok: true,
        json: async () => [
          { originIndex: 0, destinationIndex: 1, distanceMeters: 15300, duration: '2400s', condition: 'ROUTE_EXISTS' },
          { originIndex: 0, destinationIndex: 0, condition: 'ROUTE_NOT_FOUND' },
        ],
      };
    });
    try {
      const out = await location.travelInfo({ lat: 18.52, lng: 73.85 }, [{ lat: 18.53, lng: 73.84 }, { lat: 18.59, lng: 73.73 }, null]);
      expect(out[0].source).toBe('estimate'); // no route -> keeps estimate
      expect(out[1]).toEqual({ distanceKm: 15.3, travelMinutes: 40, source: 'google' });
      expect(out[2]).toBeNull();
    } finally {
      config.googleMapsApiKey = originalKey;
      global.fetch = originalFetch;
    }
  });

  test('location API: status, cities, geocode fallback, distance', async () => {
    const { token } = await register('student');
    const status = await request(app).get('/api/location/status').set(auth(token));
    expect(status.body.data).toMatchObject({ provider: 'estimate', googleConfigured: false });
    const cities = await request(app).get('/api/location/cities').set(auth(token));
    expect(cities.body.data.cities.length).toBeGreaterThan(40);
    const geo = await request(app).get('/api/location/geocode').query({ address: 'Salt Lake, Kolkata' }).set(auth(token));
    expect(geo.body.data).toMatchObject({ city: 'Kolkata', source: 'city-list', approximate: true });
    expect((await request(app).get('/api/location/geocode').query({ address: 'zzzz' }).set(auth(token))).status).toBe(404);
    const dist = await request(app)
      .post('/api/location/distance')
      .set(auth(token))
      .send({ origin: { lat: 18.52, lng: 73.85 }, destinations: [{ lat: 19.07, lng: 72.87 }] });
    expect(dist.body.data.results[0].distanceKm).toBeGreaterThan(100);
    const map = await request(app).get('/api/location/static-map').query({ lat: 18.5, lng: 73.8 }).set(auth(token));
    expect(map.status).toBe(503); // clearly unavailable without a key
  });
});

describe('Earnings', () => {
  test('estimate = hours × wage; monthly = weekly × 52/12', async () => {
    expect(earnings.estimate({ hourlyWage: 150, hoursPerWeek: 10 })).toMatchObject({ weeklyEarnings: 1500, monthlyEarnings: 6500 });
    const { token } = await register('student');
    const res = await request(app).post('/api/earnings/estimate').set(auth(token)).send({ hourlyWage: 200, hoursPerWeek: 12 });
    expect(res.body.data).toMatchObject({ weeklyEarnings: 2400, monthlyEarnings: 10400 });
    expect((await request(app).post('/api/earnings/estimate').set(auth(token)).send({ hourlyWage: -5, hoursPerWeek: 2 })).status).toBe(400);
  });

  test('summary with no accepted shifts is all zeros', async () => {
    const { token } = await register('student');
    const res = await request(app).get('/api/earnings/summary').set(auth(token));
    expect(res.body.data.thisWeek.earnings).toBe(0);
    expect(res.body.data.weeks).toHaveLength(8);
  });
});

describe('Saved jobs, notifications, dashboards, contact, health', () => {
  test('save and unsave a job', async () => {
    const employer = await register('employer');
    const student = await register('student');
    const { job } = await createJob(employer.token);
    expect((await request(app).post(`/api/saved-jobs/${job.id}`).set(auth(student.token))).status).toBe(201);
    expect((await request(app).post(`/api/saved-jobs/${job.id}`).set(auth(student.token))).status).toBe(201); // idempotent
    const list = await request(app).get('/api/saved-jobs').set(auth(student.token));
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0].job.title).toBe('Weekend Barista');
    const detail = await request(app).get(`/api/jobs/${job.id}`).set(auth(student.token));
    expect(detail.body.data.saved).toBe(true);
    await request(app).delete(`/api/saved-jobs/${job.id}`).set(auth(student.token));
    expect((await request(app).get('/api/saved-jobs').set(auth(student.token))).body.data.items).toHaveLength(0);
  });

  test('notifications: list, unread count, mark read', async () => {
    const { token, user } = await register('student');
    await Notification.create([
      { user: user.id, title: 'One' },
      { user: user.id, title: 'Two' },
    ]);
    const list = await request(app).get('/api/notifications').set(auth(token));
    expect(list.body.data).toMatchObject({ total: 2, unread: 2 });
    await request(app).patch(`/api/notifications/${list.body.data.items[0].id}/read`).set(auth(token));
    expect((await request(app).get('/api/notifications/unread-count').set(auth(token))).body.data.unread).toBe(1);
    await request(app).patch('/api/notifications/read-all').set(auth(token));
    expect((await request(app).get('/api/notifications/unread-count').set(auth(token))).body.data.unread).toBe(0);

    const other = await register('student');
    expect((await request(app).patch(`/api/notifications/${list.body.data.items[0].id}/read`).set(auth(other.token))).status).toBe(404);
  });

  test('new matching job notifies interested students', async () => {
    const student = await register('student');
    await request(app).put('/api/students/me/profile').set(auth(student.token)).send({ preferredCategories: ['food_service'] });
    const employer = await register('employer');
    await createJob(employer.token);
    await new Promise((r) => setTimeout(r, 100)); // notification is sent in the background
    expect(await Notification.countDocuments({ user: student.user.id, type: 'job_match' })).toBe(1);
  });

  test('student and employer dashboards', async () => {
    const employer = await register('employer');
    const student = await register('student');
    await createJob(employer.token);
    const sd = await request(app).get('/api/students/me/dashboard').set(auth(student.token));
    expect(sd.status).toBe(200);
    expect(sd.body.data.stats).toMatchObject({ totalApplications: 0, savedJobs: 0, acceptedShifts: 0 });
    expect(sd.body.data.completion.percent).toBe(0);
    const ed = await request(app).get('/api/employers/me/dashboard').set(auth(employer.token));
    expect(ed.status).toBe(200);
    expect(ed.body.data.stats).toMatchObject({ activeJobs: 1, totalJobs: 1, totalApplicants: 0, shiftSlots: 3 });
  });

  test('contact form validates input and is rate limited', async () => {
    const bad = await request(app).post('/api/contact').send({ name: 'A', email: 'x', message: 'short' });
    expect(bad.status).toBe(400);
    let last;
    // The rejected request above also counts: 1 + 9 = 10 requests allowed per hour.
    for (let i = 0; i < 9; i += 1) {
      last = await request(app).post('/api/contact').send({ name: 'Tester', email: 't@test.com', message: 'Hello, this is a test message.' });
    }
    expect(last.status).toBe(201);
    const limited = await request(app).post('/api/contact').send({ name: 'Tester', email: 't@test.com', message: 'Hello, this is a test message.' });
    expect(limited.status).toBe(429);
  });

  test('health endpoint reports database and AI status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'ok', database: 'connected', aiService: 'down', location: 'estimate' });
  });
});
