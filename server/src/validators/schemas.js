/**
 * Input validation schemas (zod).
 *
 * Every route that accepts input validates it here first, so controllers can
 * trust req.body / req.validated. Unknown fields are stripped automatically.
 */
const { z } = require('zod');
const {
  ROLES,
  JOB_CATEGORIES,
  EDUCATION_LEVELS,
  SCHEDULE_TYPES,
  EMPLOYER_SETTABLE_STATUSES,
  APPLICATION_STATUSES,
} = require('../config/constants');
const { TIME_RE, isValidDateString } = require('../utils/time');

// ---------- small building blocks ----------

/** Treat "" and null from HTML forms as "not provided". */
const opt = (schema) => z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');
const dateStr = z.string().refine(isValidDateString, 'must be a date in YYYY-MM-DD format');
const timeStr = z.string().regex(TIME_RE, 'must be a time in HH:mm format');
const text = (max) => z.string().trim().max(max);
const stringList = (maxItems, maxLen) => z.array(z.string().trim().min(1).max(maxLen)).max(maxItems);

const idParam = z.object({ id: objectId });
const jobIdParam = z.object({ jobId: objectId });

const locationInput = z.object({
  address: opt(text(200)),
  city: opt(text(80)),
  lat: opt(z.coerce.number().min(-90).max(90)),
  lng: opt(z.coerce.number().min(-180).max(180)),
});

// ---------- time blocks (shifts, classes, availability) ----------

const timeBlockBase = {
  recurrence: z.enum(['weekly', 'once']).default('weekly'),
  daysOfWeek: opt(z.array(z.number().int().min(0).max(6)).max(7)),
  date: opt(dateStr),
  endDate: opt(dateStr),
  validFrom: opt(dateStr),
  validUntil: opt(dateStr),
  startTime: timeStr,
  endTime: timeStr,
};

function blockRules(value, ctx) {
  if (value.startTime === value.endTime) {
    ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'End time must differ from start time' });
  }
  if (value.recurrence === 'weekly' && !(value.daysOfWeek && value.daysOfWeek.length)) {
    ctx.addIssue({ code: 'custom', path: ['daysOfWeek'], message: 'Choose at least one day' });
  }
  if (value.recurrence === 'once' && !value.date) {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'A date is required for a one-off entry' });
  }
  if (value.endDate && value.date && value.endDate < value.date) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after the date' });
  }
  if (value.validFrom && value.validUntil && value.validUntil < value.validFrom) {
    ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'Must be on or after the start date' });
  }
}

const shiftBody = z
  .object({
    title: opt(text(80)),
    ...timeBlockBase,
    capacity: opt(z.coerce.number().int().min(1).max(500)),
    isActive: opt(z.boolean()),
  })
  .superRefine(blockRules);

const academicBody = z
  .object({
    title: text(120).min(1, 'Title is required'),
    type: z.enum(SCHEDULE_TYPES).default('class'),
    ...timeBlockBase,
    location: opt(text(120)),
    isMandatory: opt(z.boolean()),
    notes: opt(text(500)),
  })
  .superRefine(blockRules);

const availabilityBody = z
  .object({
    kind: z.enum(['available', 'unavailable']).default('available'),
    ...timeBlockBase,
    note: opt(text(200)),
  })
  .superRefine(blockRules);

// ---------- auth ----------

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const register = z
  .object({
    name: text(80).min(2, 'Name must be at least 2 characters'),
    email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
    password,
    role: z.enum(Object.values(ROLES)),
    companyName: opt(text(120)),
  })
  .superRefine((v, ctx) => {
    if (v.role === ROLES.EMPLOYER && !v.companyName) {
      ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Company name is required for employers' });
    }
  });

const login = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Password is required').max(128),
});

const changePassword = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});

// ---------- profiles ----------

const yearNum = opt(z.coerce.number().int().min(1950).max(2100));
const monthStr = opt(z.string().regex(/^\d{4}-\d{2}$/, 'must be YYYY-MM'));

const studentProfile = z.object({
  name: opt(text(80).min(2)),
  headline: opt(text(140)),
  bio: opt(text(1500)),
  phone: opt(text(20)),
  college: opt(text(160)),
  skills: opt(stringList(100, 60)),
  education: opt(
    z
      .array(
        z.object({
          degree: text(120).min(1, 'Degree is required'),
          field: opt(text(120)),
          institution: opt(text(160)),
          level: z.enum(EDUCATION_LEVELS).default('bachelor'),
          startYear: yearNum,
          endYear: yearNum,
        })
      )
      .max(20)
  ),
  experience: opt(
    z
      .array(
        z.object({
          title: text(120).min(1, 'Job title is required'),
          organization: opt(text(160)),
          startDate: monthStr,
          endDate: monthStr,
          current: opt(z.boolean()),
          description: opt(text(1000)),
        })
      )
      .max(30)
  ),
  certifications: opt(stringList(30, 160)),
  projects: opt(z.array(z.object({ name: text(120).min(1), description: opt(text(1000)) })).max(30)),
  preferredCategories: opt(z.array(z.enum(JOB_CATEGORIES)).max(JOB_CATEGORIES.length)),
  preferredLocations: opt(stringList(10, 80)),
  location: opt(locationInput),
  maxTravelDistanceKm: opt(z.coerce.number().min(1).max(200)),
  expectedHourlyRate: opt(z.coerce.number().min(0).max(100000)),
  expectedMonthlyEarnings: opt(z.coerce.number().min(0).max(10000000)),
  maxHoursPerWeek: opt(z.coerce.number().min(1).max(60)),
  visibleToEmployers: opt(z.boolean()),
  resumeId: opt(objectId),
});

const employerProfile = z.object({
  name: opt(text(80).min(2)),
  companyName: opt(text(120).min(2)),
  industry: opt(text(80)),
  description: opt(text(2000)),
  website: opt(z.url('Enter a full URL, e.g. https://example.com').max(200)),
  phone: opt(text(20)),
  companySize: opt(z.enum(['1-10', '11-50', '51-200', '201-1000', '1000+'])),
  location: opt(locationInput),
});

// ---------- jobs ----------

const jobFields = {
  title: text(120).min(3, 'Title must be at least 3 characters'),
  description: text(5000).min(20, 'Description must be at least 20 characters'),
  category: z.enum(JOB_CATEGORIES),
  requiredSkills: opt(stringList(30, 60)),
  preferredQualifications: opt(stringList(20, 160)),
  minEducationLevel: opt(z.enum(EDUCATION_LEVELS)),
  minExperienceMonths: opt(z.coerce.number().int().min(0).max(600)),
  payType: opt(z.enum(['hourly', 'monthly'])),
  hourlyWage: opt(z.coerce.number().positive().max(100000)),
  monthlySalary: opt(z.coerce.number().positive().max(10000000)),
  currency: opt(z.string().length(3).toUpperCase()),
  vacancies: opt(z.coerce.number().int().min(1).max(1000)),
  location: opt(locationInput),
  isRemote: opt(z.boolean()),
  status: opt(z.enum(['open', 'closed'])),
  applicationDeadline: opt(dateStr),
};

const jobCreate = z.object({
  ...jobFields,
  payType: z.enum(['hourly', 'monthly']).default('hourly'),
  shifts: opt(z.array(shiftBody).max(30)),
});
const jobUpdate = z.object(jobFields).partial();

const boolString = z.enum(['true', 'false']).transform((v) => v === 'true');

const jobSearch = z.object({
  q: opt(text(100)),
  category: opt(z.enum(JOB_CATEGORIES)),
  city: opt(text(80)),
  minWage: opt(z.coerce.number().min(0)),
  remote: opt(boolString),
  skills: opt(text(300)),
  lat: opt(z.coerce.number().min(-90).max(90)),
  lng: opt(z.coerce.number().min(-180).max(180)),
  maxDistanceKm: opt(z.coerce.number().min(0.5).max(500)),
  day: opt(z.coerce.number().int().min(0).max(6)),
  sort: opt(z.enum(['newest', 'wage', 'distance'])),
  page: opt(z.coerce.number().int().min(1)),
  limit: opt(z.coerce.number().int().min(1).max(50)),
});

const extractRequirements = z.object({
  title: opt(text(120)),
  description: text(5000).min(20, 'Description must be at least 20 characters'),
});

// ---------- applications ----------

const applicationCreate = z.object({
  jobId: objectId,
  shiftIds: opt(z.array(objectId).max(30)),
  coverLetter: opt(text(2000)),
});

const applicationStatus = z.object({
  status: z.enum(EMPLOYER_SETTABLE_STATUSES),
  note: opt(text(500)),
  shiftIds: opt(z.array(objectId).max(30)),
});

const applicationRespond = z.object({ accept: z.boolean() });

const applicantsQuery = z.object({
  status: opt(z.enum(APPLICATION_STATUSES)),
  skill: opt(text(60)),
  shiftId: opt(objectId),
  sort: opt(z.enum(['match', 'newest'])),
});

// ---------- misc ----------

const weekQuery = z.object({ start: opt(dateStr) });

const earningsEstimate = z.object({
  hourlyWage: z.coerce.number().min(0).max(100000),
  hoursPerWeek: z.coerce.number().min(0).max(80),
});

const geocodeQuery = z.object({ address: text(200).min(2, 'Address is required') });

const latLng = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });
const distanceBody = z.object({ origin: latLng, destinations: z.array(latLng).min(1).max(25) });

const staticMapQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  markers: opt(text(2000)),
});

const contact = z.object({
  name: text(80).min(2, 'Please tell us your name'),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  subject: opt(text(140)),
  message: text(3000).min(10, 'Message must be at least 10 characters'),
});

const recommendationsQuery = z.object({ refresh: opt(boolString) });

const notificationsQuery = z.object({
  unread: opt(boolString),
  page: opt(z.coerce.number().int().min(1)),
  limit: opt(z.coerce.number().int().min(1).max(50)),
});

module.exports = {
  objectId,
  idParam,
  jobIdParam,
  shiftBody,
  academicBody,
  availabilityBody,
  register,
  login,
  changePassword,
  studentProfile,
  employerProfile,
  jobCreate,
  jobUpdate,
  jobSearch,
  extractRequirements,
  applicationCreate,
  applicationStatus,
  applicationRespond,
  applicantsQuery,
  weekQuery,
  earningsEstimate,
  geocodeQuery,
  distanceBody,
  staticMapQuery,
  contact,
  recommendationsQuery,
  notificationsQuery,
};
