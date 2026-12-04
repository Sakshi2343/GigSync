const request = require('supertest');
const { createApp } = require('../src/app');
const { addDays, today, dayOfWeek } = require('../src/utils/time');

const app = createApp();
let counter = 0;

async function register(role, overrides = {}) {
  counter += 1;
  const body = {
    name: role === 'student' ? `Student ${counter}` : `Employer ${counter}`,
    email: `${role}${counter}-${Date.now()}@test.com`,
    password: 'Passw0rd!',
    role,
    ...(role === 'employer' ? { companyName: `Company ${counter}` } : {}),
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.data.token, user: res.body.data.user, password: body.password };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

function jobBody(overrides = {}) {
  return {
    title: 'Weekend Barista',
    description: 'Make coffee and serve customers at our busy campus cafe on weekends.',
    category: 'food_service',
    requiredSkills: ['Barista', 'Customer Service'],
    payType: 'hourly',
    hourlyWage: 150,
    vacancies: 2,
    location: { address: 'FC Road', city: 'Pune', lat: 18.5236, lng: 73.8414 },
    shifts: [
      { title: 'Saturday Morning', recurrence: 'weekly', daysOfWeek: [6], startTime: '08:00', endTime: '13:00', capacity: 2 },
      { title: 'Weekday Afternoon', recurrence: 'weekly', daysOfWeek: [1, 3], startTime: '12:00', endTime: '15:00', capacity: 1 },
    ],
    ...overrides,
  };
}

async function createJob(token, overrides = {}) {
  const res = await request(app).post('/api/jobs').set(auth(token)).send(jobBody(overrides));
  if (res.status !== 201) throw new Error(`create job failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
}

/** Next date (YYYY-MM-DD, after today) that falls on the given weekday (0=Sun). */
function nextDate(dow, weeksAhead = 0) {
  let d = addDays(today(), 1);
  while (dayOfWeek(d) !== dow) d = addDays(d, 1);
  return addDays(d, weeksAhead * 7);
}

module.exports = { app, request, register, auth, jobBody, createJob, nextDate };
