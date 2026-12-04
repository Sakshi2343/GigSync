/**
 * DEMO SEED DATA — for local development and demos only.
 *
 * Creates clearly-labelled demo accounts (all emails end in @demo.gigsync.test,
 * a reserved test domain), Pune-based demo employers with jobs and shifts, and
 * demo students with timetables, so every screen has something to show.
 *
 * - Running it again removes the previous demo data first (only demo accounts
 *   and their data; real accounts are never touched).
 * - The demo password comes from SEED_DEMO_PASSWORD in server/.env. If it is
 *   not set, a random one is generated. Either way the accounts are written to
 *   server/.data/demo-accounts.txt (git-ignored), not printed.
 * - Refuses to run when NODE_ENV=production.
 *
 * Usage:  npm run seed            (from the server folder)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const {
  User,
  StudentProfile,
  EmployerProfile,
  Job,
  Shift,
  AcademicSchedule,
  Availability,
  Resume,
  Application,
  Recommendation,
  Notification,
  SavedJob,
} = require('../src/models');
const { today, addDays, dayOfWeek } = require('../src/utils/time');

const DEMO_DOMAIN = 'demo.gigsync.test';
const OUT_FILE = path.resolve(__dirname, '../.data/demo-accounts.txt');

const geo = (lat, lng) => ({ type: 'Point', coordinates: [lng, lat] });

/** Next date (YYYY-MM-DD) that falls on `dow` (0=Sun), at least `minDays` from today. */
function nextDow(dow, minDays = 1) {
  let d = addDays(today(), minDays);
  while (dayOfWeek(d) !== dow) d = addDays(d, 1);
  return d;
}

async function connect() {
  if (config.mongoUri) return connectDB();
  // If the dev server is already running, its embedded MongoDB is listening on
  // the embedded port. Use it instead of trying to start a second one.
  const uri = `mongodb://127.0.0.1:${config.embeddedDbPort}/gigsync`;
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 1500 });
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
    console.log('[seed] Connected to the running embedded MongoDB.');
    return 'running-embedded';
  } catch {
    await mongoose.disconnect().catch(() => undefined);
    return connectDB();
  }
}

async function removePreviousDemoData() {
  const demoUsers = await User.find({ email: new RegExp(`@${DEMO_DOMAIN.replace(/\./g, '\\.')}$`) }).select('_id').lean();
  const ids = demoUsers.map((u) => u._id);
  if (!ids.length) return 0;
  const jobs = await Job.find({ employer: { $in: ids } }).select('_id').lean();
  const jobIds = jobs.map((j) => j._id);
  await Promise.all([
    StudentProfile.deleteMany({ user: { $in: ids } }),
    EmployerProfile.deleteMany({ user: { $in: ids } }),
    Shift.deleteMany({ $or: [{ employer: { $in: ids } }, { job: { $in: jobIds } }] }),
    Application.deleteMany({ $or: [{ student: { $in: ids } }, { employer: { $in: ids } }, { job: { $in: jobIds } }] }),
    AcademicSchedule.deleteMany({ student: { $in: ids } }),
    Availability.deleteMany({ student: { $in: ids } }),
    Resume.deleteMany({ student: { $in: ids } }),
    Notification.deleteMany({ user: { $in: ids } }),
    SavedJob.deleteMany({ $or: [{ student: { $in: ids } }, { job: { $in: jobIds } }] }),
  ]);
  // Real students may have demo jobs in their saved lists / applications.
  await Shift.updateMany({}, { $pull: { assignedStudents: { $in: ids } } });
  await Job.deleteMany({ _id: { $in: jobIds } });
  await User.deleteMany({ _id: { $in: ids } });
  // Uploaded résumé files of demo students.
  ids.forEach((id) => fs.rmSync(path.join(config.uploadDir, 'resumes', String(id)), { recursive: true, force: true }));
  return ids.length;
}

async function createUser(name, local, role, passwordHash) {
  return User.create({ name, email: `${local}@${DEMO_DOMAIN}`, role, passwordHash });
}

async function main() {
  if (config.isProd) {
    console.error('[seed] Refusing to seed demo data when NODE_ENV=production.');
    process.exit(1);
  }

  const password = process.env.SEED_DEMO_PASSWORD || `Demo-${crypto.randomBytes(6).toString('hex')}1`;
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error('SEED_DEMO_PASSWORD must be at least 8 characters with a letter and a number.');
  }

  await connect();
  const removed = await removePreviousDemoData();
  if (removed) console.log(`[seed] Removed ${removed} previous demo account(s) and their data.`);

  const passwordHash = await User.hashPassword(password);
  const semesterStart = addDays(today(), -30);
  const semesterEnd = addDays(today(), 120);

  // ---------------- employers ----------------
  const employerSpecs = [
    { key: 'cafe', name: 'Meera Shah', local: 'cafe', company: 'Bean There Café (Demo)', industry: 'Cafés & restaurants', size: '11-50', city: 'Pune', address: 'FC Road, Shivajinagar', lat: 18.5236, lng: 73.8414, description: 'A busy student-friendly café near the colleges on FC Road. (Demo company)' },
    { key: 'tutoring', name: 'Vikram Rao', local: 'tutoring', company: 'BrightMinds Tutoring (Demo)', industry: 'Education', size: '11-50', city: 'Pune', address: 'Karve Road, Kothrud', lat: 18.5074, lng: 73.8077, description: 'After-school tutoring centre for classes 6–12. (Demo company)' },
    { key: 'quickkart', name: 'Anil Kumar', local: 'quickkart', company: 'QuickKart Logistics (Demo)', industry: 'E-commerce & logistics', size: '201-1000', city: 'Pune', address: 'Magarpatta Road, Hadapsar', lat: 18.5089, lng: 73.926, description: 'Same-day delivery warehouse and back office. (Demo company)' },
    { key: 'pixelnest', name: 'Zara Khan', local: 'pixelnest', company: 'PixelNest Studio (Demo)', industry: 'Design & marketing', size: '1-10', city: 'Pune', address: 'Baner Road, Baner', lat: 18.559, lng: 73.7868, description: 'A small design studio that runs social media for local brands. (Demo company)' },
    { key: 'events', name: 'Kabir Singh', local: 'events', company: 'EventSquare (Demo)', industry: 'Events', size: '11-50', city: 'Pune', address: 'North Main Road, Koregaon Park', lat: 18.5362, lng: 73.894, description: 'Concerts, college fests and corporate events. (Demo company)' },
  ];

  const employers = {};
  for (const e of employerSpecs) {
    const user = await createUser(e.name, e.local, 'employer', passwordHash);
    const profile = await EmployerProfile.create({
      user: user._id,
      companyName: e.company,
      industry: e.industry,
      companySize: e.size,
      description: e.description,
      location: { address: e.address, city: e.city, geo: geo(e.lat, e.lng) },
    });
    employers[e.key] = { user, profile, spec: e };
  }

  // ---------------- jobs + shifts ----------------
  const eventDay = nextDow(6, 10); // a Saturday ~2 weeks out
  const jobSpecs = [
    {
      key: 'barista', emp: 'cafe', title: 'Weekend Barista', category: 'food_service', hourlyWage: 160,
      requiredSkills: ['customer service', 'communication', 'cash handling', 'teamwork'],
      description: 'Make coffee, take orders and keep the counter tidy during our busy weekend rush. Training provided — friendly, punctual students welcome. Basic customer service and communication skills needed.',
      shifts: [
        { title: 'Saturday morning', recurrence: 'weekly', daysOfWeek: [6], startTime: '08:00', endTime: '13:00', capacity: 2 },
        { title: 'Sunday afternoon', recurrence: 'weekly', daysOfWeek: [0], startTime: '13:00', endTime: '18:00', capacity: 2 },
      ],
    },
    {
      key: 'tutor', emp: 'tutoring', title: 'Maths & Science Tutor (Classes 8–10)', category: 'tutoring', hourlyWage: 300,
      requiredSkills: ['mathematics', 'physics', 'teaching', 'communication'], minEducationLevel: 'high_school',
      description: 'Teach small groups of school students maths and science. You should be comfortable explaining concepts clearly and patiently. Prior tutoring experience is a plus.',
      preferredQualifications: ['Prior tutoring experience'],
      shifts: [
        { title: 'Evening batch (Mon/Wed/Fri)', recurrence: 'weekly', daysOfWeek: [1, 3, 5], startTime: '17:30', endTime: '19:30', capacity: 2 },
        { title: 'Morning batch (Tue/Thu)', recurrence: 'weekly', daysOfWeek: [2, 4], startTime: '10:00', endTime: '12:00', capacity: 1 },
      ],
    },
    {
      key: 'warehouse', emp: 'quickkart', title: 'Warehouse Packing Associate', category: 'warehouse', hourlyWage: 140,
      requiredSkills: ['inventory management', 'teamwork', 'attention to detail'],
      description: 'Pick, pack and label orders in our Hadapsar warehouse. Morning shifts on weekdays. Must be comfortable standing for long periods and working in a team.',
      shifts: [{ title: 'Weekday mornings', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '12:00', capacity: 4 }],
    },
    {
      key: 'social', emp: 'pixelnest', title: 'Social Media Content Assistant', category: 'social_media', hourlyWage: 250, isRemote: true,
      requiredSkills: ['social media marketing', 'canva', 'content writing'], preferredQualifications: ['A portfolio of posts or designs'],
      description: 'Create Instagram posts and short captions for our clients using Canva. Work remotely in the evenings. Good written English and an eye for design required; Photoshop is a bonus.',
      shifts: [{ title: 'Tue/Thu evenings (remote)', recurrence: 'weekly', daysOfWeek: [2, 4], startTime: '18:00', endTime: '21:00', capacity: 2 }],
    },
    {
      key: 'event', emp: 'events', title: 'Event Staff – College Music Fest', category: 'event_staff', hourlyWage: 200,
      requiredSkills: ['communication', 'customer service', 'teamwork'],
      description: 'Help with ticket scanning, crowd guidance and the info desk at a weekend music festival. Energetic students who enjoy talking to people are perfect for this one-off event.',
      shifts: [
        { title: 'Fest day 1', recurrence: 'once', date: eventDay, startTime: '16:00', endTime: '23:00', capacity: 10 },
        { title: 'Fest day 2', recurrence: 'once', date: addDays(eventDay, 1), startTime: '15:00', endTime: '22:00', capacity: 10 },
      ],
    },
    {
      key: 'dataentry', emp: 'quickkart', title: 'Data Entry Operator (Evenings)', category: 'data_entry', payType: 'monthly', monthlySalary: 9000,
      requiredSkills: ['ms excel', 'data entry', 'typing'], address: 'Viman Nagar', lat: 18.5679, lng: 73.9143,
      description: 'Update order and inventory records in Excel and our internal system. Fast, accurate typing and basic MS Excel needed. Weekday evening shifts from our Viman Nagar office.',
      shifts: [{ title: 'Weekday evenings', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '18:00', endTime: '21:00', capacity: 2 }],
    },
    {
      key: 'coding', emp: 'tutoring', title: 'Python Coding Mentor (Weekend)', category: 'software_development', hourlyWage: 350,
      requiredSkills: ['python', 'teaching', 'problem solving'], minEducationLevel: 'high_school', address: 'Baner', lat: 18.559, lng: 73.7868,
      description: 'Mentor school students learning Python basics in a weekend coding club. You will explain loops, functions and small projects. Engineering or computer science students preferred.',
      shifts: [{ title: 'Saturday coding club', recurrence: 'weekly', daysOfWeek: [6], startTime: '10:00', endTime: '13:00', capacity: 1 }],
    },
    {
      key: 'closing', emp: 'cafe', title: 'Late-Night Closing Crew', category: 'food_service', hourlyWage: 180,
      requiredSkills: ['customer service', 'cleaning', 'cash handling'], address: 'Hinjewadi Phase 1', lat: 18.5913, lng: 73.7389,
      description: 'Close the café at our Hinjewadi outlet on Friday and Saturday nights: serve the last customers, clean up and count the till. Shifts run past midnight.',
      shifts: [{ title: 'Fri/Sat closing', recurrence: 'weekly', daysOfWeek: [5, 6], startTime: '22:00', endTime: '02:00', capacity: 1 }],
    },
  ];

  const jobs = {};
  for (const j of jobSpecs) {
    const emp = employers[j.emp];
    const s = emp.spec;
    const job = await Job.create({
      employer: emp.user._id,
      company: emp.profile._id,
      title: j.title,
      description: j.description,
      category: j.category,
      requiredSkills: j.requiredSkills,
      preferredQualifications: j.preferredQualifications || [],
      minEducationLevel: j.minEducationLevel || 'none',
      minExperienceMonths: 0,
      payType: j.payType || 'hourly',
      hourlyWage: j.hourlyWage,
      monthlySalary: j.monthlySalary,
      currency: 'INR',
      vacancies: j.shifts.reduce((n, x) => n + x.capacity, 0),
      isRemote: Boolean(j.isRemote),
      location: j.isRemote ? { city: s.city } : { address: j.address || s.address, city: s.city, geo: geo(j.lat || s.lat, j.lng || s.lng) },
      status: 'open',
    });
    const shifts = [];
    for (const sh of j.shifts) {
      shifts.push(await Shift.create({ ...sh, job: job._id, employer: emp.user._id }));
    }
    jobs[j.key] = { job, shifts, emp };
  }

  // ---------------- students ----------------
  const studentSpecs = [
    {
      key: 'aarav', name: 'Aarav Mehta', local: 'aarav',
      headline: '2nd-year Computer Engineering student who enjoys teaching',
      college: 'Demo College of Engineering, Pune',
      bio: 'Computer engineering student comfortable with Python and Excel. I have tutored younger students in maths and enjoy working with people.',
      skills: ['python', 'ms excel', 'communication', 'customer service', 'mathematics', 'canva', 'teamwork', 'teaching'],
      education: [{ degree: 'B.E. Computer Engineering', field: 'Computer Engineering', institution: 'Demo College of Engineering, Pune', level: 'bachelor', startYear: 2025, endYear: 2029 }],
      experience: [{ title: 'Volunteer Maths Tutor', organization: 'Community library (demo)', startDate: '2025-06', current: true, description: 'Weekend maths help for class 8 students.' }],
      prefs: ['tutoring', 'food_service', 'social_media', 'data_entry'],
      location: { address: 'Shivajinagar', city: 'Pune', lat: 18.5308, lng: 73.8475 },
      expectedHourlyRate: 180, maxHoursPerWeek: 20, maxTravelDistanceKm: 12,
    },
    {
      key: 'priya', name: 'Priya Kulkarni', local: 'priya',
      headline: 'B.Com student, quick and accurate with spreadsheets', college: 'Demo Commerce College, Pune',
      bio: 'Commerce student with strong Excel and typing skills.',
      skills: ['ms excel', 'data entry', 'typing', 'accounting', 'communication', 'english'],
      education: [{ degree: 'B.Com', field: 'Commerce', institution: 'Demo Commerce College, Pune', level: 'bachelor', startYear: 2024, endYear: 2027 }],
      experience: [{ title: 'Data Entry Intern', organization: 'Local CA firm (demo)', startDate: '2025-05', endDate: '2025-07' }],
      prefs: ['data_entry', 'customer_support'],
      location: { address: 'Viman Nagar', city: 'Pune', lat: 18.5679, lng: 73.9143 },
      expectedHourlyRate: 120, maxHoursPerWeek: 18, maxTravelDistanceKm: 10,
    },
    {
      key: 'rohan', name: 'Rohan Desai', local: 'rohan',
      headline: 'Physics undergrad and coding club volunteer', college: 'Demo Science College, Pune',
      bio: 'I love explaining physics and programming to school students.',
      skills: ['mathematics', 'physics', 'teaching', 'python', 'problem solving', 'communication'],
      education: [{ degree: 'B.Sc. Physics', field: 'Physics', institution: 'Demo Science College, Pune', level: 'bachelor', startYear: 2024, endYear: 2027 }],
      experience: [{ title: 'Coding Club Volunteer', organization: 'School outreach (demo)', startDate: '2024-08', current: true }],
      prefs: ['tutoring', 'software_development'],
      location: { address: 'Kothrud', city: 'Pune', lat: 18.5074, lng: 73.8077 },
      expectedHourlyRate: 250, maxHoursPerWeek: 15, maxTravelDistanceKm: 15,
    },
    {
      key: 'sneha', name: 'Sneha Iyer', local: 'sneha',
      headline: 'BMS student who runs a small design page', college: 'Demo Management College, Pune',
      bio: 'Management student who designs social media posts for college clubs.',
      skills: ['social media marketing', 'canva', 'content writing', 'photoshop', 'english'],
      education: [{ degree: 'BMS', field: 'Management Studies', institution: 'Demo Management College, Pune', level: 'bachelor', startYear: 2025, endYear: 2028 }],
      experience: [],
      prefs: ['social_media', 'marketing', 'graphic_design', 'content_writing'],
      location: { address: 'Baner', city: 'Pune', lat: 18.559, lng: 73.7868 },
      expectedHourlyRate: 220, maxHoursPerWeek: 12, maxTravelDistanceKm: 8,
    },
  ];

  const students = {};
  for (const s of studentSpecs) {
    const user = await createUser(s.name, s.local, 'student', passwordHash);
    const profile = await StudentProfile.create({
      user: user._id,
      headline: s.headline,
      bio: s.bio,
      college: s.college,
      skills: s.skills,
      education: s.education,
      experience: s.experience,
      preferredCategories: s.prefs,
      preferredLocations: ['Pune'],
      location: { address: s.location.address, city: s.location.city, geo: geo(s.location.lat, s.location.lng) },
      expectedHourlyRate: s.expectedHourlyRate,
      maxHoursPerWeek: s.maxHoursPerWeek,
      maxTravelDistanceKm: s.maxTravelDistanceKm,
      visibleToEmployers: true,
    });
    students[s.key] = { user, profile };
  }

  // Timetables. Weekday lectures every morning: this is what makes the
  // warehouse job (weekday mornings) disappear from recommendations.
  const term = { validFrom: semesterStart, validUntil: semesterEnd };
  const timetable = {
    aarav: [
      { title: 'Lectures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '13:00', location: 'Main building', isMandatory: true, ...term },
      { title: 'Data Structures Lab', type: 'lab', recurrence: 'weekly', daysOfWeek: [3], startTime: '14:00', endTime: '17:00', location: 'Lab 2', isMandatory: true, ...term },
      { title: 'Optional seminar', type: 'other', recurrence: 'weekly', daysOfWeek: [4], startTime: '16:00', endTime: '17:00', isMandatory: false, ...term },
      { title: 'Mid-semester exam: Mathematics III', type: 'exam', recurrence: 'once', date: nextDow(5, 7), startTime: '14:00', endTime: '19:00', isMandatory: true },
    ],
    priya: [{ title: 'Lectures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '12:30', isMandatory: true, ...term }],
    rohan: [
      { title: 'Lectures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '10:00', endTime: '15:00', isMandatory: true, ...term },
      { title: 'Physics practicals', type: 'lab', recurrence: 'weekly', daysOfWeek: [2], startTime: '15:00', endTime: '18:00', isMandatory: true, ...term },
    ],
    sneha: [{ title: 'Lectures', type: 'class', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5, 6], startTime: '07:30', endTime: '12:00', isMandatory: true, ...term }],
  };
  for (const [key, items] of Object.entries(timetable)) {
    await AcademicSchedule.insertMany(items.map((i) => ({ ...i, student: students[key].user._id })));
  }
  await Availability.insertMany([
    { student: students.aarav.user._id, kind: 'available', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '14:00', endTime: '21:30' },
    { student: students.aarav.user._id, kind: 'available', recurrence: 'weekly', daysOfWeek: [0, 6], startTime: '08:00', endTime: '20:00' },
    { student: students.priya.user._id, kind: 'available', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '17:00', endTime: '22:00' },
    { student: students.rohan.user._id, kind: 'available', recurrence: 'weekly', daysOfWeek: [6, 0], startTime: '09:00', endTime: '18:00' },
    { student: students.sneha.user._id, kind: 'available', recurrence: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], startTime: '17:00', endTime: '22:00' },
  ]);

  // ---------------- applications (various stages) ----------------
  const now = new Date();
  const ago = (h) => new Date(now.getTime() - h * 3600 * 1000);
  const app = (studentKey, jobKey, status, { requested = [0], offered = [], history = [] } = {}) => {
    const { job, shifts, emp } = jobs[jobKey];
    return Application.create({
      job: job._id,
      student: students[studentKey].user._id,
      employer: emp.user._id,
      requestedShifts: requested.map((i) => shifts[i]._id),
      offeredShifts: offered.map((i) => shifts[i]._id),
      status,
      coverLetter: 'Demo application created by the seed script.',
      statusHistory: [{ status: 'applied', at: ago(72), by: 'student' }, ...history],
      matchScore: null, // computed live on the applicants page
    });
  };

  await app('aarav', 'barista', 'shortlisted', { history: [{ status: 'shortlisted', at: ago(30), by: 'employer', note: 'Great availability on Saturdays!' }] });
  await app('aarav', 'tutor', 'offered', { offered: [0], history: [{ status: 'offered', at: ago(6), by: 'employer', note: 'We would love you to take the evening batch.' }] });
  await app('priya', 'dataentry', 'applied');
  await app('sneha', 'social', 'applied');
  await app('rohan', 'coding', 'hired', { offered: [0], history: [{ status: 'offered', at: ago(48), by: 'employer' }, { status: 'hired', at: ago(40), by: 'student' }] });
  await Shift.updateOne({ _id: jobs.coding.shifts[0]._id }, { $addToSet: { assignedStudents: students.rohan.user._id } });

  await SavedJob.create({ student: students.aarav.user._id, job: jobs.event.job._id });

  await Notification.insertMany([
    { user: students.aarav.user._id, type: 'application_status', title: 'You received an offer', message: 'BrightMinds Tutoring (Demo) offered you a place for “Maths & Science Tutor”.', link: '/student/applications', createdAt: ago(6) },
    { user: students.aarav.user._id, type: 'application_status', title: 'You were shortlisted', message: 'Bean There Café (Demo) shortlisted your application for “Weekend Barista”.', link: '/student/applications', read: true, createdAt: ago(30) },
    { user: employers.quickkart.user._id, type: 'application_received', title: 'New applicant: Priya Kulkarni', message: 'For “Data Entry Operator (Evenings)”.', link: `/employer/jobs/${jobs.dataentry.job._id}/applicants`, createdAt: ago(70) },
    { user: employers.pixelnest.user._id, type: 'application_received', title: 'New applicant: Sneha Iyer', message: 'For “Social Media Content Assistant”.', link: `/employer/jobs/${jobs.social.job._id}/applicants`, createdAt: ago(70) },
  ]);

  // Jobs changed: drop any cached recommendations so they are recomputed.
  await Recommendation.deleteMany({});

  // ---------------- write the accounts file ----------------
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const lines = [
    '# GigSync DEMO accounts (created by server/scripts/seed.js) — local development only.',
    `# Generated ${now.toISOString()}. Every account below uses the same password.`,
    `password: ${password}`,
    '',
    'Students:',
    ...studentSpecs.map((s) => `  ${s.local}@${DEMO_DOMAIN}  (${s.name})`),
    '',
    'Employers:',
    ...employerSpecs.map((e) => `  ${e.local}@${DEMO_DOMAIN}  (${e.company})`),
    '',
  ];
  fs.writeFileSync(OUT_FILE, lines.join('\n'), { mode: 0o600 });

  console.log(`[seed] Created ${employerSpecs.length} demo employers, ${jobSpecs.length} jobs, ${studentSpecs.length} demo students.`);
  console.log(`[seed] Demo logins: aarav@${DEMO_DOMAIN} (student), cafe@${DEMO_DOMAIN} (employer) and more.`);
  console.log(`[seed] Password${process.env.SEED_DEMO_PASSWORD ? ' is SEED_DEMO_PASSWORD from server/.env' : ' was generated'}; all accounts are listed in ${path.relative(process.cwd(), OUT_FILE)}`);
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB().catch(() => undefined));
