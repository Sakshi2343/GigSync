/**
 * End-to-end smoke test against the RUNNING services (backend + AI service).
 *
 *   npm run seed   # create demo data first
 *   npm run dev    # in another terminal
 *   npm run smoke  # this script
 *
 * It uses the demo accounts from server/.data/demo-accounts.txt and CHANGES
 * demo data (applies to a job, accepts an offer, uploads docs/sample-resume.pdf).
 * Run `npm run seed` again afterwards for a fresh demo.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pw = fs.readFileSync(`${ROOT}/server/.data/demo-accounts.txt`, 'utf8').match(/^password: (.+)$/m)[1];
const API = process.env.GIGSYNC_API || 'http://127.0.0.1:5050/api';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };
async function call(method, path, token, body, isForm) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data, error: json.error };
}
const login = async (email) => (await call('POST', '/auth/login', null, { email, password: pw })).data.token;

const student = await login('aarav@demo.gigsync.test');
check('student login', Boolean(student));
const recs = await call('GET', '/recommendations/jobs?refresh=true', student);
check('recommendations 200', recs.status === 200, `${recs.data?.results.length} results, ${recs.data?.excluded.length} excluded`);
const titles = recs.data.results.map((r) => `${r.job.title} (${r.score})`);
results.push('      ranked: ' + titles.join(' | '));
const excludedTitles = recs.data.excluded.map((x) => x.job?.title);
check('warehouse (weekday mornings) excluded for student with morning lectures', excludedTitles.includes('Warehouse Packing Associate'), recs.data.excluded.map((x) => `${x.job?.title}: ${x.reasons[0]}`).join(' / '));
const tutor = recs.data.results.find((r) => r.job.title.startsWith('Maths'));
check('tutor job shift statuses', Boolean(tutor), tutor?.shifts.map((s) => `${s.title}=${s.status}`).join(', '));
check('scores within 0-100 and sorted', recs.data.results.every((r, i, a) => r.score >= 0 && r.score <= 100 && (i === 0 || a[i - 1].score >= r.score)));
const b = recs.data.results[0]?.breakdown;
const sum = b ? Object.values(b).reduce((s, f) => s + f.points, 0) : 0;
check('breakdown points add up to score', Math.abs(sum - recs.data.results[0].score) < 1.01, `sum=${sum.toFixed(1)} score=${recs.data.results[0].score}`);

// resume upload through backend -> AI service
const pdf = fs.readFileSync(`${ROOT}/docs/sample-resume.pdf`);
const form = new FormData();
form.append('resume', new Blob([pdf], { type: 'application/pdf' }), 'sample-resume.pdf');
const up = await call('POST', '/resumes', student, form, true);
check('resume upload parsed by AI service', up.status === 201 && up.data.resume.status === 'parsed', `${up.data?.resume.parsed?.skills.length} skills, ${up.data?.resume.parsed?.education.length} education, ${up.data?.resume.parsed?.experience.length} experience`);
const notPdf = new FormData();
notPdf.append('resume', new Blob([Buffer.from('hello world, not a pdf')], { type: 'application/pdf' }), 'fake.pdf');
const bad = await call('POST', '/resumes', student, notPdf, true);
check('fake PDF rejected', bad.status === 400 || bad.status === 415, `${bad.status}: ${bad.error?.message}`);

// apply to a clashing shift must fail
const apps = await call('GET', '/applications/mine', student);
const offer = apps.data.applications.find((a) => a.status === 'offered');
check('seeded offer present', Boolean(offer));
const event = recs.data.results.find((r) => r.job.title.startsWith('Event'));
if (event) {
  const ap = await call('POST', '/applications', student, { jobId: event.job.id, shiftIds: event.shifts.filter((s) => s.compatible).map((s) => s.shiftId) });
  check('apply to compatible event shifts', ap.status === 201, `matchScore=${ap.data?.application.matchScore}`);
}
const wh = recs.data.excluded.find((x) => x.job?.title === 'Warehouse Packing Associate');
const whJob = await call('GET', `/jobs/${wh.jobId}`, student);
const clash = await call('POST', '/applications', student, { jobId: wh.jobId, shiftIds: [whJob.data.shifts[0].id] });
check('apply to clashing shift rejected (409)', clash.status === 409, clash.error?.message);

// accept offer -> shifts + earnings
const acc = await call('POST', `/applications/${offer.id}/respond`, student, { accept: true });
check('accept offer', acc.status === 200 && acc.data.application.status === 'hired', acc.error?.message);
const earn = await call('GET', '/earnings/summary', student);
check('earnings after hire', earn.status === 200 && earn.data.typical.weeklyHours > 0, `typical ${earn.data?.typical.weeklyHours} h/week = ₹${earn.data?.typical.weeklyEarnings}/week`);
const week = await call('GET', '/schedule/week', student);
check('week calendar', week.status === 200, `${week.data?.events.length} events, work ${week.data?.totals.workHours} h, class ${week.data?.totals.classHours} h, conflicts ${week.data?.conflicts.filter((c) => !c.compatible).length}`);

// employer side
const emp = await login('tutoring@demo.gigsync.test');
const mine = await call('GET', '/jobs/mine', emp);
const tutorJob = mine.data.jobs.find((j) => j.title.startsWith('Maths'));
const appl = await call('GET', `/jobs/${tutorJob.id}/applications`, emp);
check('employer applicants (live AI scores)', appl.status === 200 && !appl.data.aiUnavailable, appl.data?.applications.map((a) => `${a.student.name}:${a.status}:${a.matchScore}(${a.scoreSource})`).join(', '));
const cands = await call('GET', `/recommendations/candidates/${tutorJob.id}`, emp);
check('AI candidates', cands.status === 200, cands.data?.candidates.map((c) => `${c.displayName}:${c.score}:${c.compatibleShiftCount}/${c.totalShiftCount}`).join(', '));
check('candidates hide contact details', cands.data.candidates.every((c) => !('email' in c) && !('phone' in c)));
const forbidden = await call('GET', '/recommendations/jobs', emp);
check('employer blocked from student endpoint (403)', forbidden.status === 403);
const ext = await call('POST', '/jobs/extract-requirements', emp, { title: 'Weekend tutor', description: 'Looking for a student who can teach maths and physics to class 10, good communication, at least 6 months experience. Saturdays 10am to 1pm. Pay Rs 300 per hour.' });
check('extract requirements via AI', ext.status === 200, JSON.stringify({ skills: ext.data?.requiredSkills, exp: ext.data?.minExperienceMonths, wage: ext.data?.hourlyWage, shifts: ext.data?.suggestedShifts?.length, cat: ext.data?.category }));
const notif = await call('GET', '/notifications', emp);
check('employer notified of offer response', notif.data.items.some((n) => /accept/i.test(n.title + n.message)), notif.data.items[0]?.title);
const loc = await call('GET', '/location/status', emp);
check('location provider', loc.status === 200, `${loc.data.provider} (googleConfigured=${loc.data.googleConfigured})`);
const map = await call('GET', '/location/static-map?lat=18.5&lng=73.8', emp);
check('static map without key returns 503', map.status === 503, map.error?.message);
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
