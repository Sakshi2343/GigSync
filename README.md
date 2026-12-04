# GigSync

**AI-based part-time job and shift recommendation platform for students.**

Students upload a résumé, enter their class timetable and say when they're free to work. GigSync then recommends part-time jobs and shifts that fit around their classes. Every recommendation has a 0–100 score and the reasons behind it. Employers post jobs with one or more shifts, review applicants and see which students fit their shifts.

> **Honesty note.** The "AI" is a **rule-based, explainable matching engine**: weighted scoring, TF-IDF cosine text similarity, a curated skill dictionary and a constraint-based timetable checker. It is **not a trained machine-learning model**. No accuracy figures are claimed, and the weights are hand-chosen starting values. GigSync shows pay and estimates earnings but **does not process payments or payroll**.

---



---

## Features

**Students**
- Profile with skills, education, experience, projects, certifications, pay expectations, weekly hour limit, travel distance and location. A completion meter shows what's missing.
- Résumé upload (PDF). Skills, education, experience, projects and certifications are extracted, then reviewed and confirmed by the student before anything is saved. Nothing is invented.
- Academic timetable: weekly classes and labs, one-off or multi-day exams, mandatory or optional, with semester start/end dates. Plus weekly or one-off availability and "unavailable" blocks.
- Weekly calendar showing classes, exams, availability and accepted shifts. Clashes are flagged with an icon and the word "Conflict", not by colour alone.
- **Recommendations** ranked by match score, with a per-factor breakdown, matched, related and missing skills, plain-language reasons, and shift-by-shift compatibility. Jobs whose shifts all clash with mandatory commitments are hidden and listed separately with the reason.
- Job search with filters (text, category, city, minimum pay, remote, shift day, distance), sorting and a map.
- Save jobs, apply to specific shifts (clashing shifts are blocked), track status with history, accept or decline offers, withdraw, leave a shift.
- Earnings: this week, this month, a typical week and month, per job, an 8-week chart with a table view, and a what-if calculator. Dates that clash with an exam are left out of the estimate.
- Notifications for shortlist, offer, rejection, shift changes and more.

**Employers**
- Company profile and dashboard: open jobs, applicants, hires and shift coverage.
- Create, edit, close and delete jobs with multiple shifts (weekly, one-off and overnight), each with its own capacity.
- "Suggest requirements" extracts skills, experience, education, category, pay and shift times from a job description for review.
- Applicants page: live match scores, which shifts each applicant can work *right now*, filters (status, skill, shift), résumé download, shortlist, offer specific shifts, or reject with a note.
- **AI candidates**: students who made their profile visible, ranked for the job. For privacy only the first name and last initial are shown, with no contact details.

**Platform**
- Public pages: Landing (with contact form), About, How it works, Features, Contact, Login, Register (student/employer).
- Role-based access control on every API route and in the UI.
- Responsive design (desktop sidebar, mobile drawer) using the palette Primary `#424769`, Secondary `#676F9D`, Dark `#2D3250`, Accent `#F9B17A`, Background `#F7F8FC`.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Axios, lucide-react, react-hot-toast |
| Backend | Node.js, Express 5 (JavaScript), Mongoose 9, JWT, bcrypt, zod validation, helmet, express-rate-limit, multer |
| Database | MongoDB (Atlas in production; an embedded local MongoDB is started automatically in development) |
| AI service | Python, FastAPI, pypdf, scikit-learn (TF-IDF + cosine similarity), pydantic |
| Maps (optional) | Google Geocoding API, Routes API (`computeRouteMatrix`), Maps Static API — called **only from the backend** |
| Tests | Jest + Supertest (backend), pytest (AI service), Vitest (frontend utilities), an end-to-end smoke script |

## Architecture

```
 Browser (React SPA, :5173)
     │  /api/*  (JWT in Authorization header)
     ▼
 Express API (:5050) ──────────────► MongoDB (Atlas, or embedded in dev :27027)
     │   validation · RBAC · business rules · conflict checks · caching
     │
     ├──► FastAPI AI service (:8000, X-Internal-Key)
     │        résumé parsing · skill extraction · TF-IDF similarity · weighted scoring
     │
     └──► Google Maps Platform (optional; server-side key)
              otherwise: built-in city list + straight-line distance estimate
```

- The browser only talks to the Express API. The AI service and the Google key are never exposed to the frontend.
- If the AI service is down, the rest of the app keeps working. Recommendations show a clear "service unavailable" message, and applicant lists fall back to the score saved when the student applied.
- Full design (requirements, decisions, database schema, risks): [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

**MongoDB collections (13):** `users`, `studentprofiles`, `employerprofiles`, `jobs`, `shifts`, `academicschedules`, `availabilities`, `resumes`, `applications`, `recommendations` (cache with TTL), `notifications`, `savedjobs`, `contactmessages`.

## Folder structure

```
Gigsync/
├── package.json            # root scripts: setup, dev, seed, test, smoke
├── client/                 # React + TypeScript frontend
│   └── src/
│       ├── components/     # ui/, jobs/, schedule/, location/, charts/, landing/, layout/
│       ├── context/        # AuthContext (session + role)
│       ├── hooks/          # useAsync, useDebounce
│       ├── layouts/        # PublicLayout, DashboardLayout
│       ├── pages/          # public/, auth/, student/, employer/, shared/
│       ├── services/       # Axios API clients (one per area)
│       ├── types/          # TypeScript types mirroring API responses
│       └── utils/          # formatting, constants
├── server/                 # Express API
│   ├── src/
│   │   ├── config/         # env, db (Atlas / embedded), constants
│   │   ├── controllers/    # request handlers
│   │   ├── middleware/     # auth, validate, errors, rate limits, upload, sanitize
│   │   ├── models/         # Mongoose schemas
│   │   ├── routes/         # route definitions
│   │   ├── services/       # matching, schedule conflicts, location, earnings, AI client, notifications
│   │   ├── validators/     # zod schemas
│   │   └── data/cities.js  # fallback city coordinates
│   ├── scripts/seed.js     # DEMO data (clearly labelled)
│   └── tests/              # Jest + Supertest
├── ai-service/             # FastAPI service
│   ├── app/                # routes/, services/, models/, utils/ (skill taxonomy)
│   ├── scripts/            # sample résumé generator
│   └── tests/              # pytest
├── scripts/smoke-test.mjs  # end-to-end check against running services
└── docs/                   # ARCHITECTURE.md, API.md, sample-resume.pdf
```

## Quick start

**Prerequisites**
- Node.js **20.19 or newer** (built and tested with Node 26.12 / npm 12.2)
- Python **3.9 or newer** (built and tested with Python 3.9.6)
- No MongoDB installation is needed for development. On first start the backend downloads a MongoDB binary (about 100 MB, once) and runs it locally.

```bash
npm run setup
```

That installs the root, server and client dependencies, creates `ai-service/.venv` and installs the Python packages.

**Create the environment files** (skip if they already exist):

```bash
cp server/.env.example server/.env
cp ai-service/.env.example ai-service/.env
```

Then edit them. In `server/.env`, set `JWT_SECRET` and `AI_SERVICE_KEY`. Put the **same** `AI_SERVICE_KEY` in `ai-service/.env`. To generate random values:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**Load demo data (optional, recommended):**

```bash
npm run seed
```

This creates demo employers, jobs with shifts and students with timetables in Pune. All demo emails end in `@demo.gigsync.test`. The password comes from `SEED_DEMO_PASSWORD` in `server/.env`, or is generated randomly. The account list and password are written to `server/.data/demo-accounts.txt` (git-ignored). Running the seed again replaces only the demo data.

**Start everything:**

```bash
npm run dev
```

Open http://localhost:5173. Try `aarav@demo.gigsync.test` (a student with morning lectures and a pending offer) or `tutoring@demo.gigsync.test` (an employer).

## Environment configuration

Real `.env` files are git-ignored. Only the `.env.example` files belong in version control.

### `server/.env`

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `production` makes `MONGODB_URI` and `JWT_SECRET` mandatory and disables the embedded DB and seeding |
| `PORT` | no | `5050` | API port |
| `MONGODB_URI` | prod | *(empty)* | MongoDB Atlas connection string. Empty in development = embedded MongoDB in `server/.data/db` |
| `JWT_SECRET` | **yes** | – | Long random string used to sign login tokens |
| `JWT_EXPIRES_IN` | no | `7d` | Token lifetime |
| `CLIENT_URL` | no | `http://localhost:5173` | Allowed browser origin(s) for CORS, comma-separated |
| `AI_SERVICE_URL` | no | `http://localhost:8000` | FastAPI service address |
| `AI_SERVICE_KEY` | **yes** | – | Shared secret sent as `X-Internal-Key`; must match `ai-service/.env` |
| `GOOGLE_MAPS_API_KEY` | no | *(empty)* | Enables Google geocoding, travel times and map images |
| `GOOGLE_TRAVEL_MODE` | no | `transit` | `driving`, `transit`, `walking` or `bicycling` |
| `AVG_CITY_SPEED_KMH` | no | `22` | Speed used for travel-time estimates without Google |
| `MAX_RESUME_MB` | no | `5` | Résumé size limit |
| `AUTH_RATE_LIMIT` / `UPLOAD_RATE_LIMIT` | no | `30` / `20` | Requests per 15 minutes per IP |
| `RECOMMENDATION_TTL_MINUTES` | no | `30` | Recommendation cache lifetime |
| `SEED_DEMO_PASSWORD` | no | *(random)* | Password for demo accounts created by `npm run seed` |

### `ai-service/.env`

| Variable | Default | Purpose |
|---|---|---|
| `AI_SERVICE_KEY` | – | Must match the server. If empty, the service accepts unauthenticated calls and logs a warning (development only) |
| `MAX_RESUME_MB` | `5` | PDF size limit |
| `GIGSYNC_WEIGHT_SKILLS` … `_EXPERIENCE` | 0.35 / 0.25 / 0.15 / 0.15 / 0.10 | Scoring weights (normalised to sum to 1) |
| `SIMILARITY_SATURATION` | `0.35` | Cosine similarity that counts as a full text-similarity score |

### `client/.env` (optional — values are public, never put secrets here)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_PROXY` | `http://localhost:5050` | Where the dev server proxies `/api` |
| `VITE_API_URL` | `/api` | Set only if the built frontend is hosted separately from the API |
| `VITE_CURRENCY` / `VITE_LOCALE` | `INR` / `en-IN` | Money and date formatting |
| `VITE_MAX_RESUME_MB` | `5` | Client-side size check (the server enforces its own limit) |

## MongoDB Atlas setup

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com).
2. **Database Access** → add a database user with a strong password (role: *Read and write to any database*, or scoped to `gigsync`).
3. **Network Access** → add your IP address (for local testing) or your server's IP.
4. **Connect → Drivers** → copy the connection string, add the database name, and put it in `server/.env`:
   ```
   MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/gigsync?retryWrites=true&w=majority
   ```
5. Restart the backend. The log should say `Connected to MongoDB (...)`. Indexes (2dsphere, text, unique) are created automatically on start.

> The Atlas path uses the standard Mongoose connection, but it **has not been tested against a real Atlas cluster in this build**, because no credentials were available. All tests ran against a local MongoDB 8.2 instance.

## Google Maps setup (optional)

Without a key, GigSync works fully. It uses a built-in list of about 56 Indian cities for geocoding, straight-line (haversine) distance and an average city speed for travel time. Everything estimated is labelled "(est.)" in the UI, and the job map is drawn as an approximate plot.

To enable Google:
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable billing.
2. Enable **Geocoding API**, **Routes API** and **Maps Static API**. The legacy Distance Matrix API is not used.
3. Create an API key. Restrict it to those three APIs, and to your server's IP address if possible.
4. Put it in `server/.env` as `GOOGLE_MAPS_API_KEY=...` and restart the backend. The key is used only on the server. Map images are proxied through `/api/location/static-map`, so the key never reaches the browser.

> **Not verified with a real key.** The Google code paths are implemented and covered by a unit test with a mocked HTTP response, but they have **not** been tested against Google's live APIs. Google Maps usage is billed by Google beyond the free monthly credit.

## Running each service separately

```bash
npm run dev:server
```

```bash
npm run dev:ai
```

```bash
npm run dev:client
```

These are the Express API (http://localhost:5050/api), the FastAPI service (http://localhost:8000, interactive docs at `/docs`) and the Vite dev server (http://localhost:5173).

**Production build of the frontend:**

```bash
npm run build
```

The output goes to `client/dist/`. Serve it from any static host and set `VITE_API_URL` at build time if the API is on another domain. Then set `CLIENT_URL` on the server to that domain.

## API documentation

All endpoints, roles, request bodies and error codes are in **[`docs/API.md`](docs/API.md)**. In short, every response is `{ success, data }` or `{ success: false, error: { message, details } }`, authentication uses `Authorization: Bearer <token>`, and every route checks the user's role.

## How matching works

1. **Hard constraints first.** Each shift is compared minute by minute with the student's mandatory classes, labs, exams, "unavailable" blocks and other accepted shifts. Overnight shifts, semester start/end dates and one-off dates are all handled.
   - A recurring clash (for example, every Monday morning) makes that shift **incompatible**.
   - A clash on a single date (for example, an exam day) keeps the shift but lists the dates the student would need off.
   - Optional classes only add a warning.
   - A job whose shifts are all incompatible or full is **excluded**, and the reason is shown.
2. **Five factor scores (0–1)**, each multiplied by its weight and summed to a 0–100 score:

| Factor | Weight | How it's scored |
|---|---|---|
| Skills | 35% | 60% overlap with required skills (a related skill counts 0.4) + 25% TF-IDF cosine similarity between profile and job text + 15% preferred-category match |
| Availability | 25% | Share of the best compatible shift that falls inside declared availability; penalties for blocked dates, optional-class warnings, or going over the weekly hour limit |
| Location | 15% | Remote = full score; otherwise distance compared with the student's maximum travel distance (Google travel data or an estimate) |
| Pay | 15% | Offered hourly pay compared with the expected rate (monthly salaries are converted using the job's weekly hours) |
| Experience | 10% | Experience months, education level and preferred qualifications compared with the job's minimums |

The same engine ranks students for employers. The explanation text is generated from the actual numbers, so every reason shown matches the score.

## Testing

All of these were **run in this build** and the results below are the actual output:

| Suite | Command | Result |
|---|---|---|
| Backend (Jest + Supertest, MongoDB in memory) | `npm run test:server` | **75 passed** (9 suites) |
| AI service (pytest) | `npm run test:ai` | **47 passed** |
| Frontend utilities (Vitest) | `npm run test:client` | **7 passed** |
| Frontend type check + production build | `npm --prefix client run build` | passes |
| End-to-end smoke (real backend + real AI service + demo data) | `npm run smoke` (with `npm run dev` running, after `npm run seed`) | **22 / 22 checks passed** |

The backend tests cover auth, RBAC, profiles, jobs and shifts, schedules and conflict rules, applications (including capacity and conflict re-checks), résumé upload validation, recommendations and the AI-down fallback, notifications, earnings, contact and rate limits. The AI tests cover overlap and overnight logic, skill extraction, résumé parsing, job requirement extraction, scoring and the HTTP endpoints.

The UI was also checked by hand in a Chromium-based browser at desktop size and at 375 px (mobile): landing, login, student dashboard, recommendations with breakdown, schedule calendar with an exam clash, job search with map, earnings chart, employer dashboard, AI candidates and the job form with requirement extraction. No console errors were seen. There is no automated browser (E2E UI) test suite yet.

`npm run smoke` changes demo data: it applies to jobs, accepts an offer and uploads `docs/sample-resume.pdf`. Run `npm run seed` again afterwards for a fresh demo.

## Security

- Passwords are hashed with **bcrypt** (12 rounds) and never stored or returned in plain text. The hash field is excluded from queries by default.
- JWT secret, database URI, AI key and Google key are read from environment variables. None are hard-coded, and real `.env` files are git-ignored. In production the server refuses to start without `JWT_SECRET` and `MONGODB_URI`.
- Every request body, query and URL parameter is validated with zod. Unknown fields are stripped, and keys containing `$` or `.` are removed to prevent NoSQL injection.
- Role checks on every route, plus ownership checks (employers only see their own jobs' applicants; students only their own data).
- Résumé uploads: PDF only (checks the `%PDF-` file signature, not just the extension), size-limited, stored outside the web root with random names, and downloadable only by the owner or an employer the student applied to.
- `helmet` security headers, a CORS allow-list, and rate limits on login/registration, uploads and the contact form.
- Privacy: employers see contact details only for students who applied to their job. The candidate search shows first name + last initial only, and students can turn off profile visibility.

## Known limitations

- **Matching is rule-based**, not a trained model. Weights are hand-chosen and have not been validated against real hiring outcomes. TF-IDF similarity is word-based, so it doesn't understand synonyms beyond the curated skill dictionary (168 skills in 16 groups).
- **Résumé parsing** works on text-based PDFs in English, with rule-based section detection. Scanned/image PDFs are rejected with a message (no OCR). Unusual layouts can be mis-parsed, which is why the student reviews everything before saving.
- **Google Maps and MongoDB Atlas are implemented but untested with real credentials** (see above).
- **One timezone.** All times are treated as the server's local time.
- Job search loads at most 500 matching jobs per query and paginates in memory. Recommendations consider up to 300 open jobs, and candidate ranking up to 300 visible students. That's fine at this project's scale, but large deployments would need pre-filtering.
- The JWT is kept in `localStorage`, which is simple but exposed to XSS. httpOnly cookies + CSRF protection would be the next step. There are no refresh tokens, email verification or password-reset emails.
- Notifications are in-app only and polled every 45 seconds (no websockets, email or SMS). Contact-form messages are stored but not emailed.
- Résumé files are stored on the local disk; production should use object storage. The embedded MongoDB is for development only.
- Earnings are estimates from accepted shifts. GigSync processes no payments or payroll, by design.
- There is no admin role or moderation tooling.

## Task status

**Completed**
- Phase 1 architecture document (`docs/ARCHITECTURE.md`)
- Express + MongoDB backend: auth, RBAC, 13 collections, all student and employer modules, notifications, earnings, location fallback, contact
- FastAPI AI service: PDF résumé parsing, skill extraction, job requirement extraction, TF-IDF similarity, weighted explainable scoring, shift-conflict detection
- React frontend: public pages, auth, student and employer dashboards and all module pages, responsive layout
- Demo seed data, root run scripts, an end-to-end smoke test
- Tests: backend 75, AI 47, frontend 7, smoke 22/22 — all passing
- Manual browser check (desktop + mobile)

**Pending / not done**
- Testing with a real MongoDB Atlas cluster and a real Google Maps key (no credentials available)
- Deployment configuration (hosting, HTTPS, process manager)
- Automated browser (E2E UI) tests
- Email notifications, password reset, email verification, admin panel

**Failed**
- None outstanding. Problems found during the build were fixed and re-tested, including: job descriptions like "3 months tutoring experience" not being read as experience, a dashboard tile that showed 0 clashes while the calendar showed one, earnings that counted shifts on exam days, chart text too small on narrow screens, and the seed leaving old demo résumé files behind.
