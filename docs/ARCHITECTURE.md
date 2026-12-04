# GigSync – Phase 1: Requirement Analysis & Architecture

This document is the design reference for GigSync. It records *why* things are built
the way they are, so it is useful when presenting the project or extending it.

---

## 1. Requirement analysis

GigSync has two roles (Student, Employer) and one core promise:

> **Recommend part-time jobs and shifts that never clash with a student's mandatory
> academic commitments, ranked by an explainable compatibility score.**

Everything else (profiles, resumes, location, earnings, notifications) feeds or
surfaces that promise.

| Area | What it needs |
|---|---|
| Identity | Register/login, JWT, bcrypt, role-based access (student vs employer) |
| Student data | Profile, resume (PDF) → extracted skills/education/experience, academic timetable, availability, preferences (category, location, pay) |
| Employer data | Company profile, jobs, multiple shifts per job, vacancies, pay |
| Matching | Rule-based weighted score (0–100) + hard schedule constraints + explanation |
| Workflow | Apply → shortlist/reject → offer (with shifts) → student accepts → shifts assigned |
| Scheduling | Weekly calendar, conflict detection, weekly hours, earnings estimate |
| Location | Geocoding, distance, travel time, distance filter, map |
| Platform | Notifications, saved jobs, validation, rate limiting, tests, docs |

## 2. Missing information & decisions taken

| Missing / ambiguous | Decision |
|---|---|
| No MongoDB Atlas connection string | Server uses `MONGODB_URI` when set (Atlas). In development only, if unset, it starts an **embedded local MongoDB** (`mongodb-memory-server`) persisted to `server/.data/db`. Production refuses to start without `MONGODB_URI`. |
| No Google Maps API key | `GOOGLE_MAPS_API_KEY` is read **only by the backend**. Without it: geocoding uses a built-in city list or browser coordinates, distance = straight-line (Haversine), travel time = distance ÷ average city speed. Every value is labelled `source: "google"` or `source: "estimate"` in the API and UI. |
| "Semantic similarity" library | Default is **TF-IDF + cosine similarity** (scikit-learn) plus a hand-built skill taxonomy (aliases + related-skill groups). This is lexical/knowledge-based, *not* a trained deep model. The similarity code is isolated in one module so an embedding model (e.g. sentence-transformers) can be swapped in later. |
| Exam vs weekly shift clash | A weekly shift that overlaps a weekly class is **incompatible**. A weekly shift that only overlaps a one-off exam is **compatible except on that date** (the date is listed as blocked, small score penalty). A one-off shift on an exam slot is incompatible. |
| How shifts become "accepted" | Employer sends an **offer** with specific shifts → student **accepts** → server re-checks conflicts and capacity → student is assigned. |
| Time zones | All schedule times are local wall-clock `HH:mm` with day-of-week (0 = Sunday … 6 = Saturday) and dates as `YYYY-MM-DD`. Single time-zone assumption, documented as a limitation. |
| Currency | INR (₹) by default; configurable. |
| Payments | Not implemented (out of scope as specified). |

## 3. System architecture

```
┌──────────────────────┐     HTTPS/JSON (JWT)     ┌─────────────────────────┐
│  React + TS client   │ ───────────────────────▶ │  Node.js / Express API  │
│  (Vite, Tailwind)    │ ◀─────────────────────── │  auth, RBAC, business   │
│  port 5173           │   /api proxied in dev    │  rules, validation      │
└──────────────────────┘                          │  port 5050              │
                                                  └──┬────────────┬─────────┘
                                   Mongoose          │            │ HTTP + X-Internal-Key
                                                     ▼            ▼
                                       ┌────────────────┐  ┌──────────────────────┐
                                       │ MongoDB (Atlas │  │ FastAPI AI service   │
                                       │ or embedded)   │  │ resume parsing, NLP, │
                                       └────────────────┘  │ scoring, conflicts   │
                                                           │ port 8000 (internal) │
                                                           └──────────────────────┘
                     Google Maps (Geocoding / Distance Matrix / Static Maps) ◀── backend only
```

* **Client** never talks to the AI service or Google directly → no keys in the browser.
* **Backend** owns data, auth, RBAC, business rules (e.g. “you cannot accept a shift that clashes”).
* **AI service** is *stateless*: it receives already-loaded profile/job data and returns
  scores, explanations and parsed resumes. It has no database access, which keeps it
  easy to test and replace.

## 4. Database design (MongoDB / Mongoose)

References are used where documents grow independently or are queried on their own;
embedding is used for small, owned lists.

| Collection | Key fields | Notes |
|---|---|---|
| **User** | name, email (unique), passwordHash (hidden), role | One role per user |
| **StudentProfile** | user (unique ref), headline, skills[], education[] *(embedded)*, experience[] *(embedded)*, certifications[], projects[] *(embedded)*, preferredCategories[], preferredLocations[], location{address, city, geo(Point)}, maxTravelDistanceKm, expectedHourlyRate, expectedMonthlyEarnings, maxHoursPerWeek, visibleToEmployers, resume (ref) | 2dsphere index on `location.geo`, index on skills |
| **EmployerProfile** | user (unique ref), companyName, industry, description, website, phone, location | |
| **Job** | employer (ref User), company (ref EmployerProfile), title, description, category, requiredSkills[], preferredQualifications[], minEducationLevel, minExperienceMonths, payType, hourlyWage / monthlySalary, vacancies, location{…geo}, isRemote, status | text index, 2dsphere, category/status indexes |
| **Shift** | job (ref), employer (ref), title, recurrence (weekly/once), daysOfWeek[] or date, startTime, endTime, validFrom/validUntil, capacity, assignedStudents[] | Separate collection: queried by student calendar and by job |
| **AcademicSchedule** | student (ref), title, type (class/exam/lab/other), recurrence, daysOfWeek/date, startTime, endTime, isMandatory | Many per student |
| **Availability** | student (ref), kind (available/unavailable), recurrence, daysOfWeek/date/endDate, startTime, endTime | Many per student |
| **Resume** | student (ref), originalName, storedPath, size, status (parsed/failed), parsed (extracted data), parseError, confirmedAt | File stored on disk, outside public folders |
| **Application** | job, student, employer (refs), shifts[] (requested), offeredShifts[], coverLetter, status, statusHistory[] *(embedded)*, matchScore | Unique (job, student) |
| **Recommendation** | student, results[] *(embedded: job, score, breakdown, matched/missing skills, explanation)*, excluded[], weights, expiresAt | Cache with TTL index |
| **Notification** | user, type, title, message, link, read | Index (user, read, createdAt) |
| **SavedJob** | student, job | Unique (student, job) |
| **ContactMessage** | name, email, message | Public contact form |

Shared “time block” fields (recurrence, daysOfWeek, date, startTime, endTime…) are
defined once and reused by Shift, AcademicSchedule and Availability.

## 5. API structure (prefix `/api`)

| Module | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/password` |
| Student profile | `GET/PUT /students/me/profile`, `GET /students/me/dashboard` |
| Resume | `POST /resumes`, `GET /resumes/me`, `GET /resumes/me/file` |
| Employer profile | `GET/PUT /employers/me/profile`, `GET /employers/me/dashboard` |
| Jobs | `GET /jobs` (search/filter/near), `GET /jobs/mine`, `GET /jobs/:id`, `POST /jobs`, `PUT /jobs/:id`, `DELETE /jobs/:id`, `POST /jobs/extract-requirements` |
| Shifts | `GET/POST /jobs/:jobId/shifts`, `PUT/DELETE /shifts/:id`, `GET /shifts/mine`, `POST /shifts/:id/drop` |
| Schedule | `GET/POST /schedule/academic`, `PUT/DELETE /schedule/academic/:id`, same for `/schedule/availability`, `GET /schedule/week`, `GET /schedule/conflicts` |
| Recommendations | `GET /recommendations/jobs`, `GET /recommendations/jobs/:jobId`, `GET /recommendations/candidates/:jobId` |
| Applications | `POST /applications`, `GET /applications/mine`, `PATCH /applications/:id/withdraw`, `POST /applications/:id/respond`, `GET /jobs/:jobId/applications`, `PATCH /applications/:id/status`, `GET /applications/:id/resume` |
| Saved jobs | `GET /saved-jobs`, `POST/DELETE /saved-jobs/:jobId` |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` |
| Earnings | `GET /earnings/summary`, `POST /earnings/estimate` |
| Location | `GET /location/status`, `GET /location/cities`, `GET /location/geocode`, `POST /location/distance`, `GET /location/static-map` |
| Misc | `GET /health`, `POST /contact` |

Response shape: `{ success: true, data }` or `{ success: false, error: { message, details? } }`.

## 6. How the AI recommendation engine works

1. **Collect** (Node): student profile, academic schedule, availability, already-accepted
   shifts, and open jobs with their shifts. Distance/travel time is computed by the backend
   location service (Google or estimate) and attached to each job.
2. **Hard constraints** (Python `schedule.py`): every shift is expanded into weekly or dated
   segments and checked against mandatory classes/exams, unavailable periods and other
   accepted shifts (overnight shifts are split across midnight). Shifts that clash are
   marked incompatible with the exact reason. A job with **no compatible shift is
   excluded** from normal recommendations (returned separately with reasons).
3. **Soft scores** (each 0–1):
   * **Skills (35%)** = 0.60 × skill overlap (exact/alias match = 1, related skill = 0.4)
     + 0.25 × TF-IDF cosine similarity of profile text vs job text + 0.15 × category preference match.
   * **Availability (25%)** = share of the best compatible shift that falls inside the
     student's declared available windows, penalised if weekly hours exceed the student's limit.
   * **Location (15%)** = 1 for remote; otherwise decays with distance relative to the
     student's maximum travel distance.
   * **Salary (15%)** = offered hourly wage ÷ expected hourly wage (capped at 1).
   * **Experience & qualifications (10%)** = experience months vs requirement and
     education level vs requirement.
4. **Final score** = Σ weightᵢ × scoreᵢ × 100, rounded. Weights live in
   `ai-service/app/config.py`, can be overridden via environment variables, and are
   normalised to sum to 1.
5. **Explanation**: matched skills, missing skills, per-factor sentences and blocked dates.

**Honesty note:** this is a transparent, rule-based weighted scoring system with classic
NLP (TF-IDF, cosine similarity, taxonomy matching). It is **not** a trained machine
learning model and no accuracy figures are claimed. Real ML would need labelled
outcome data (e.g. which recommendations led to successful hires), which a new platform
does not yet have.

Employer-side candidate ranking runs the same scoring in reverse (one job vs many
students) and returns only non-sensitive fields (no phone, address or timetable details).

## 7. Development risks

| Risk | Mitigation |
|---|---|
| No Atlas/Maps credentials during development | Embedded MongoDB + labelled distance estimates; both switch to real services through env vars only |
| PDF text extraction fails (scanned/image PDFs) | Clear error, resume marked `failed`, manual profile entry always available |
| Skill extraction misses unusual skills | Taxonomy + “Skills” section tokens; student always reviews/edits before saving |
| Time-overlap bugs (overnight shifts, weekday numbering) | One documented convention (0 = Sunday), dedicated unit tests in both JS and Python |
| AI service down | Backend returns HTTP 503 with a clear message; the rest of the app keeps working |
| Privacy of student data shown to employers | Candidate endpoints whitelist fields; `visibleToEmployers` opt-out |
| Google Maps cost | Prefilter by straight-line distance; Distance Matrix only for the nearest 25 jobs |

## 8. Phased plan

1. Architecture (this document)
2. Project setup: client (Vite + React + TS + Tailwind), server (Express + Mongoose), AI service (FastAPI)
3. Backend: models, auth, RBAC, jobs/shifts, profiles, schedule, applications, notifications
4. AI service: resume parsing, skill extraction, job requirement extraction, similarity, scoring, conflicts
5. Frontend: public pages, auth, student & employer dashboards and all feature pages
6. Location & scheduling: geocoding, distance, calendar, earnings
7. Integration & testing: Jest + Supertest (API), pytest (AI), browser walkthrough
8. Finalisation: README, API docs, security review, run instructions
