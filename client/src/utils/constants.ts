import type { ApplicationStatus, FactorKey } from '../types';

/** Must match server/src/config/constants.js */
export const JOB_CATEGORIES: { value: string; label: string }[] = [
  { value: 'retail', label: 'Retail' },
  { value: 'food_service', label: 'Food service' },
  { value: 'tutoring', label: 'Tutoring' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'customer_support', label: 'Customer support' },
  { value: 'data_entry', label: 'Data entry' },
  { value: 'event_staff', label: 'Event staff' },
  { value: 'content_writing', label: 'Content writing' },
  { value: 'graphic_design', label: 'Graphic design' },
  { value: 'software_development', label: 'Software development' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'social_media', label: 'Social media' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'research_assistant', label: 'Research assistant' },
  { value: 'other', label: 'Other' },
];

export const categoryLabel = (value?: string) => JOB_CATEGORIES.find((c) => c.value === value)?.label ?? value ?? '';

export const EDUCATION_LEVELS = [
  { value: 'none', label: 'No requirement' },
  { value: 'high_school', label: 'Class 12 / High school' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'bachelor', label: "Bachelor's degree" },
  { value: 'master', label: "Master's degree" },
  { value: 'doctorate', label: 'Doctorate' },
];

export const educationLabel = (value?: string) => EDUCATION_LEVELS.find((e) => e.value === value)?.label ?? value ?? '';

export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Display order for weeks: Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const STATUS_META: Record<ApplicationStatus, { label: string; tone: 'neutral' | 'brand' | 'accent' | 'success' | 'danger' | 'muted' }> = {
  applied: { label: 'Applied', tone: 'neutral' },
  shortlisted: { label: 'Shortlisted', tone: 'brand' },
  offered: { label: 'Offer received', tone: 'accent' },
  hired: { label: 'Hired', tone: 'success' },
  declined: { label: 'Declined', tone: 'muted' },
  rejected: { label: 'Not selected', tone: 'danger' },
  withdrawn: { label: 'Withdrawn', tone: 'muted' },
};

export const FACTOR_META: Record<FactorKey, { label: string; description: string }> = {
  skills: { label: 'Skills', description: 'Required skills you have, related skills and how similar your profile text is to the job.' },
  availability: { label: 'Availability', description: 'How well the best shift fits inside your available hours, without clashing with classes.' },
  location: { label: 'Location', description: 'Distance and travel time compared with your maximum travel distance.' },
  salary: { label: 'Pay', description: 'Offered hourly pay compared with your expected pay.' },
  experience: { label: 'Experience', description: 'Experience months, education level and preferred qualifications.' },
};

export const FACTOR_ORDER: FactorKey[] = ['skills', 'availability', 'location', 'salary', 'experience'];
