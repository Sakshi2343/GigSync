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

2 instance.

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
