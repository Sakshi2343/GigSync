# GigSync REST API

Base URL: `http://localhost:5050/api` (the frontend calls it as `/api` through the Vite proxy).

## Conventions

- **Auth:** send `Authorization: Bearer <token>` (from `/auth/register` or `/auth/login`). Tokens expire after `JWT_EXPIRES_IN` (default 7 days).
- **Roles:** `S` = student only, `E` = employer only, `any` = any logged-in user, `public` = no login. A wrong role gets `403`.
- **Success:** `{ "success": true, "data": { ... } }`
- **Error:** `{ "success": false, "error": { "message": "...", "details": [ { "field": "email", "message": "..." } ] } }`
  Status codes: `400` validation, `401` not logged in, `403` wrong role / not your resource, `404`, `409` conflict (duplicate, schedule clash, full shift), `413` file too large, `415` not a PDF, `429` rate limit, `503` AI service or Google Maps unavailable.
- **Formats:** times `HH:mm` (24 h), dates `YYYY-MM-DD`, days of week `0`=Sunday … `6`=Saturday. A shift whose end time is earlier than its start time runs overnight.
- **Time block** (used by shifts, classes and availability):
  `{ recurrence: "weekly" | "once", daysOfWeek?: number[], date?: "YYYY-MM-DD", endDate?, validFrom?, validUntil?, startTime: "HH:mm", endTime: "HH:mm" }`

## Health

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/health` | public | API status, database state, AI service up/down, location provider |

## Auth

| Method | Path | Role | Body / notes |
|---|---|---|---|
| POST | `/auth/register` | public | `{ name, email, password, role: "student"\|"employer", companyName? }` — password ≥ 8 chars with a letter and a number; employers need `companyName`. Rate limited. |
| POST | `/auth/login` | public | `{ email, password }` → `{ token, user }`. Rate limited. |
| GET | `/auth/me` | any | Current user |
| PATCH | `/auth/password` | any | `{ currentPassword, newPassword }` |

## Student profile, résumé and schedule

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/students/me/profile` | S | Profile, completion % and missing items |
| PUT | `/students/me/profile` | S | Update any of: `name, headline, bio, phone, college, skills[], education[], experience[], certifications[], projects[], preferredCategories[], preferredLocations[], location{address,city,lat,lng}, maxTravelDistanceKm, expectedHourlyRate, expectedMonthlyEarnings, maxHoursPerWeek, visibleToEmployers, resumeId` (marks a résumé as reviewed) |
| GET | `/students/me/dashboard` | S | Stats, upcoming shifts (7 days), this week's classes, earnings snapshot |
| POST | `/resumes` | S | `multipart/form-data` field `resume` (PDF, ≤ `MAX_RESUME_MB`). Stored on disk, parsed by the AI service. Rate limited. |
| GET | `/resumes/me` | S | Latest résumé with parsed data (or `null`) |
| GET | `/resumes/me/file` | S | Download your PDF |
| GET / POST | `/schedule/academic` | S | List / create classes, labs, exams: `{ title, type: class\|lab\|exam\|other, isMandatory, location?, notes?, ...timeBlock }` |
| PUT / DELETE | `/schedule/academic/:id` | S | Update / delete (own entries only) |
| GET / POST | `/schedule/availability` | S | List / create: `{ kind: available\|unavailable, note?, ...timeBlock }` |
| PUT / DELETE | `/schedule/availability/:id` | S | Update / delete |
| GET | `/schedule/week?start=YYYY-MM-DD` | S | Calendar events for the week (classes, availability, accepted shifts with `conflict` flags) + totals |
| GET | `/schedule/conflicts` | S | Accepted shifts checked against the current timetable |

## Jobs and shifts

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/jobs` | any | Search open jobs. Query: `q, category, city, minWage, remote, skills (comma list), day (0–6), lat, lng, maxDistanceKm, sort (newest\|wage\|distance), page, limit (≤ 50)`. Students' saved location is used as origin when `lat/lng` are missing. |
| GET | `/jobs/mine` | E | Your jobs with applicant counts and shift coverage |
| POST | `/jobs/extract-requirements` | E | `{ title?, description }` → suggested skills, experience, education, category, pay and shifts (AI service) |
| POST | `/jobs` | E | Create: `{ title, description, category, requiredSkills[], preferredQualifications[], minEducationLevel, minExperienceMonths, payType: hourly\|monthly, hourlyWage \| monthlySalary, vacancies, location, isRemote, status, applicationDeadline, shifts?: [{ title, capacity, ...timeBlock }] }` |
| GET | `/jobs/:id` | any | Job details + shifts. Students also get `saved` and their `application`; the owner sees assigned students. |
| PUT | `/jobs/:id` | E (owner) | Partial update (shifts are edited through the shift endpoints) |
| DELETE | `/jobs/:id` | E (owner) | Deletes the job, its shifts and applications; notifies affected students |
| GET | `/jobs/:jobId/shifts` | any | Shifts of a job |
| POST | `/jobs/:jobId/shifts` | E (owner) | Add a shift |
| PUT / DELETE | `/shifts/:id` | E (owner) | Edit (capacity can't go below filled spots; hired students are notified) / delete |
| GET | `/shifts/mine` | S | Accepted shifts + next 14 days of occurrences |
| POST | `/shifts/:id/drop` | S | Leave an accepted shift (employer is notified) |

## Applications

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/applications` | S | `{ jobId, shiftIds?: [], coverLetter? }` — `409` if a requested shift clashes with mandatory commitments or you already applied |
| GET | `/applications/mine` | S | Your applications with status history and shifts |
| PATCH | `/applications/:id/withdraw` | S | Withdraw (releases your shifts if you were hired) |
| POST | `/applications/:id/respond` | S | `{ accept: boolean }` on an offer. Accepting re-checks conflicts and capacity, then assigns you to the shifts. |
| GET | `/jobs/:jobId/applications` | E (owner) | Applicants with live match scores (snapshot if the AI service is down), compatible shifts and contact details. Query: `status, skill, shiftId, sort (match\|newest)` |
| PATCH | `/applications/:id/status` | E (owner) | `{ status: shortlisted\|offered\|rejected, note?, shiftIds? }` — allowed moves: applied→shortlisted/offered/rejected, shortlisted→offered/rejected, offered→rejected, hired→rejected |
| GET | `/applications/:id/resume` | E (owner) | Applicant's résumé PDF (only for students who applied to your job) |

## Recommendations (AI)

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/recommendations/jobs?refresh=true` | S | Ranked jobs with score, factor breakdown, skills, shift compatibility, explanation, plus `excluded` jobs and the reasons. Cached for `RECOMMENDATION_TTL_MINUTES`; profile/schedule/job changes invalidate the cache. |
| GET | `/recommendations/jobs/:jobId` | S | Match details for one job |
| GET | `/recommendations/candidates/:jobId` | E (owner) | Visible students ranked for the job. Privacy: first name + last initial, no email/phone. |

## Other

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/saved-jobs` | S | Saved jobs |
| POST / DELETE | `/saved-jobs/:jobId` | S | Save / unsave |
| GET | `/notifications?unread=true&page=1` | any | Notifications (paginated) |
| GET | `/notifications/unread-count` | any | Unread count |
| PATCH | `/notifications/:id/read` · `/notifications/read-all` | any | Mark read |
| GET | `/earnings/summary` | S | This week / month / typical earnings, by job, next 8 weeks, skipped clash dates |
| POST | `/earnings/estimate` | any | `{ hourlyWage, hoursPerWeek }` → weekly and monthly estimate |
| GET | `/location/status` | any | `google` or `estimate` provider |
| GET | `/location/cities` | any | Built-in city list (fallback geocoding) |
| GET | `/location/geocode?address=` | any | Google Geocoding when configured, otherwise city-list match (approximate) |
| POST | `/location/distance` | any | `{ origin: {lat,lng}, destinations: [{lat,lng}] }` (≤ 25) → distance/time per destination and its source |
| GET | `/location/static-map?lat&lng&markers=lat,lng;lat,lng` | any | PNG map via Google Static Maps (`503` without a key — the key never reaches the browser) |
| POST | `/contact` | public | `{ name, email, subject?, message }` — stored in the database. Rate limited. |

## Internal AI service (FastAPI, port 8000)

Called only by the backend, with header `X-Internal-Key: <AI_SERVICE_KEY>`. Interactive docs: `http://localhost:8000/docs`.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Engine name and active weights |
| POST | `/resume/parse` | PDF upload → structured résumé |
| POST | `/resume/parse-text` | Plain text → structured résumé |
| POST | `/jobs/extract` | Job description → requirements |
| POST | `/match/jobs` | One student + many jobs → ranked results and exclusions |
| POST | `/match/candidates` | One job + many students → ranked candidates |
| POST | `/schedule/check` | Shift vs commitments conflict check |
