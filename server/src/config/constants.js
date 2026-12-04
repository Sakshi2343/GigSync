/**
 * Shared constants (enums) used by models, validation and the API.
 * Keeping them in one place avoids typos and keeps the frontend options in sync
 * (the client fetches nothing from here; it has its own copy in client/src/utils/constants.ts).
 */

const ROLES = Object.freeze({ STUDENT: 'student', EMPLOYER: 'employer' });

const JOB_CATEGORIES = Object.freeze([
  'retail',
  'food_service',
  'tutoring',
  'delivery',
  'customer_support',
  'data_entry',
  'event_staff',
  'content_writing',
  'graphic_design',
  'software_development',
  'marketing',
  'social_media',
  'hospitality',
  'warehouse',
  'research_assistant',
  'other',
]);

// Ordered from lowest to highest so we can compare levels by index.
const EDUCATION_LEVELS = Object.freeze(['none', 'high_school', 'diploma', 'bachelor', 'master', 'doctorate']);

const SCHEDULE_TYPES = Object.freeze(['class', 'lab', 'exam', 'other']);

const APPLICATION_STATUSES = Object.freeze([
  'applied', // student submitted
  'shortlisted', // employer is interested
  'offered', // employer offered specific shifts
  'hired', // student accepted the offer -> shifts assigned
  'declined', // student declined the offer
  'rejected', // employer rejected
  'withdrawn', // student withdrew
]);

// Statuses an employer is allowed to set manually.
const EMPLOYER_SETTABLE_STATUSES = Object.freeze(['shortlisted', 'offered', 'rejected']);

const NOTIFICATION_TYPES = Object.freeze([
  'application_received',
  'application_status',
  'application_withdrawn',
  'offer_response',
  'shift_assigned',
  'shift_dropped',
  'shift_changed',
  'job_match',
  'job_removed',
  'system',
]);

module.exports = {
  ROLES,
  JOB_CATEGORIES,
  EDUCATION_LEVELS,
  SCHEDULE_TYPES,
  APPLICATION_STATUSES,
  EMPLOYER_SETTABLE_STATUSES,
  NOTIFICATION_TYPES,
};
