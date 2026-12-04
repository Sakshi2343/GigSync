/** Shared TypeScript types mirroring the backend API responses. */

export type Role = 'student' | 'employer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt?: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LocationInput {
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
}

export interface StoredLocation {
  address?: string;
  city?: string;
  geo?: { type: 'Point'; coordinates: [number, number] };
}

export type Recurrence = 'weekly' | 'once';

export interface TimeBlock {
  recurrence: Recurrence;
  daysOfWeek?: number[];
  date?: string;
  endDate?: string;
  validFrom?: string;
  validUntil?: string;
  startTime: string;
  endTime: string;
}

export interface Education {
  _id?: string;
  degree: string;
  field?: string;
  institution?: string;
  level: string;
  startYear?: number;
  endYear?: number;
}

export interface Experience {
  _id?: string;
  title: string;
  organization?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  description?: string;
}

export interface Project {
  _id?: string;
  name: string;
  description?: string;
}

export interface StudentProfile {
  id: string;
  headline?: string;
  bio?: string;
  phone?: string;
  college?: string;
  skills: string[];
  education: Education[];
  experience: Experience[];
  certifications: string[];
  projects: Project[];
  preferredCategories: string[];
  preferredLocations: string[];
  location?: StoredLocation;
  coordinates: LatLng | null;
  maxTravelDistanceKm?: number;
  expectedHourlyRate?: number;
  expectedMonthlyEarnings?: number;
  maxHoursPerWeek?: number;
  visibleToEmployers: boolean;
  experienceMonths: number;
  highestEducationLevel: string;
  resume?: { _id: string; originalName: string; status: string; createdAt: string; confirmedAt?: string } | null;
}

export interface Completion {
  percent: number;
  missing: { key: string; label: string }[];
}

export interface StudentProfileResponse {
  user: User;
  profile: StudentProfile;
  completion: Completion;
  warnings?: string[];
}

export interface EmployerProfile {
  id: string;
  companyName: string;
  industry?: string;
  description?: string;
  website?: string;
  phone?: string;
  companySize?: string;
  location?: StoredLocation;
  coordinates: LatLng | null;
}

export interface Shift extends TimeBlock {
  id: string;
  title: string;
  capacity: number;
  filled: number;
  spotsLeft: number;
  hoursPerOccurrence: number;
  weeklyHours: number;
  isActive: boolean;
  assignedStudents?: { id: string; name?: string }[];
}

export interface JobSummary {
  id: string;
  title: string;
  category: string;
  companyName?: string;
  city?: string;
  address?: string;
  coordinates: LatLng | null;
  isRemote: boolean;
  payType: 'hourly' | 'monthly';
  hourlyWage?: number;
  monthlySalary?: number;
  currency?: string;
  vacancies: number;
  requiredSkills: string[];
  status: 'open' | 'closed';
  createdAt: string;
  shiftCount?: number;
}

export interface JobListItem extends JobSummary {
  descriptionPreview: string;
  shifts: Shift[];
  distanceKm: number | null;
  travelMinutes: number | null;
  travelSource: 'google' | 'estimate' | null;
  saved: boolean;
  applicationStatus: ApplicationStatus | null;
}

export interface JobDetails extends JobSummary {
  description: string;
  preferredQualifications: string[];
  minEducationLevel: string;
  minExperienceMonths: number;
  applicationDeadline?: string;
  employerId: string;
  company: { name: string; industry?: string; description?: string; website?: string; companySize?: string; city?: string } | null;
  isOwner: boolean;
}

export type ShiftStatus = 'compatible' | 'partial' | 'conflict' | 'full';

export interface ShiftCompatibility {
  shiftId: string;
  title: string;
  compatible: boolean;
  status: ShiftStatus;
  reasons: string[];
  blockedDates: string[];
  warnings: string[];
  availabilityFit: number | null;
  weeklyHours: number;
}

export interface BreakdownItem {
  score: number;
  weight: number;
  points: number;
  details: Record<string, unknown>;
}

export type FactorKey = 'skills' | 'availability' | 'location' | 'salary' | 'experience';

export interface MatchResult {
  jobId: string;
  score: number;
  compatible: boolean;
  breakdown: Record<FactorKey, BreakdownItem>;
  matchedSkills: string[];
  missingSkills: string[];
  relatedSkills?: { skill: string; via: string }[];
  explanation: string[];
  shifts: ShiftCompatibility[];
  bestShiftId?: string | null;
  reasons?: string[];
  distanceKm?: number;
  travelMinutes?: number;
  travelSource?: 'google' | 'estimate';
  weights?: Record<FactorKey, number>;
}

export interface Recommendation extends Omit<MatchResult, 'jobId' | 'compatible'> {
  job: JobSummary;
  saved: boolean;
  applicationStatus: ApplicationStatus | null;
}

export interface RecommendationsResponse {
  generatedAt: string;
  weights: Record<FactorKey, number>;
  engine: string;
  travelSource: 'google' | 'estimate';
  results: Recommendation[];
  excluded: { jobId: string; reasons: string[]; score: number; job: JobSummary }[];
}

export type ApplicationStatus = 'applied' | 'shortlisted' | 'offered' | 'hired' | 'declined' | 'rejected' | 'withdrawn';

export interface ShiftRef extends TimeBlock {
  id: string;
  title: string;
}

export interface StudentApplication {
  id: string;
  status: ApplicationStatus;
  matchScore: number | null;
  coverLetter?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: { status: ApplicationStatus; at: string; note?: string; by?: string }[];
  job: JobSummary | null;
  requestedShifts: ShiftRef[];
  offeredShifts: ShiftRef[];
}

export interface Applicant {
  id: string;
  status: ApplicationStatus;
  createdAt: string;
  coverLetter?: string;
  statusHistory: { status: ApplicationStatus; at: string; note?: string }[];
  requestedShiftIds: string[];
  offeredShiftIds: string[];
  compatibleShiftIds: string[];
  matchScore: number | null;
  scoreSource: 'live' | 'snapshot';
  breakdown?: Record<FactorKey, BreakdownItem>;
  matchedSkills?: string[];
  missingSkills?: string[];
  explanation?: string[];
  student: {
    id: string;
    name: string;
    email: string;
    headline?: string;
    college?: string;
    city?: string;
    skills: string[];
    education: Education[];
    experienceMonths: number;
    experience: { title: string; organization?: string }[];
    hasResume: boolean;
  };
}

export interface Candidate {
  studentId: string;
  displayName: string;
  headline?: string;
  city?: string;
  skills: string[];
  education: { degree: string; field?: string; institution?: string } | null;
  experienceMonths: number;
  score: number;
  compatible: boolean;
  breakdown: Record<FactorKey, BreakdownItem>;
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string[];
  compatibleShiftCount: number;
  totalShiftCount: number;
  applicationStatus: ApplicationStatus | null;
}

export interface AcademicEntry extends TimeBlock {
  _id: string;
  title: string;
  type: 'class' | 'lab' | 'exam' | 'other';
  location?: string;
  isMandatory: boolean;
  notes?: string;
}

export interface AvailabilityEntry extends TimeBlock {
  _id: string;
  kind: 'available' | 'unavailable';
  note?: string;
}

export interface CalendarEvent {
  id: string;
  source: 'academic' | 'availability' | 'shift';
  kind: string;
  title: string;
  date: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  hours: number;
  location?: string;
  companyName?: string;
  jobId?: string | null;
  conflict?: boolean;
  isMandatory?: boolean;
}

export interface ShiftConflict {
  shiftId: string;
  shiftTitle: string;
  jobId: string | null;
  jobTitle?: string;
  compatible: boolean;
  conflicts: { withTitle: string; withType: string; when: string }[];
  blockedDates: string[];
  warnings: string[];
}

export interface WeekResponse {
  weekStart: string;
  weekEnd: string;
  events: CalendarEvent[];
  conflicts: ShiftConflict[];
  totals: { workHours: number; classHours: number };
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message?: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface EarningsSummary {
  currency: string;
  thisWeek: { from: string; to: string; hours: number; earnings: number };
  thisMonth: { from: string; to: string; hours: number; earnings: number };
  typical: { weeklyHours: number; weeklyEarnings: number; monthlyEarnings: number };
  maxHoursPerWeek: number | null;
  overWeeklyLimit: boolean;
  byJob: {
    jobId: string;
    title: string;
    companyName?: string;
    payType: string;
    hourlyRate: number;
    rateIsEstimated: boolean;
    shiftCount: number;
    typicalWeeklyHours: number;
    weekHours: number;
    weekEarnings: number;
    monthHours: number;
    monthEarnings: number;
  }[];
  weeks: { weekStart: string; hours: number; earnings: number }[];
  /** Shift dates left out because they clash with an exam or other mandatory commitment. */
  skippedDates?: string[];
  note: string;
}

export interface ParsedResume {
  name?: string | null;
  contact?: { email?: string | null; phone?: string | null; links?: string[] };
  summary?: string | null;
  skills: { name: string; known: boolean; source: string }[];
  education: (Education & { score?: string; raw?: string })[];
  experience: (Experience & { months?: number; raw?: string })[];
  projects: Project[];
  certifications: string[];
  sectionsFound?: string[];
  warnings: string[];
  method?: string;
}

export interface ResumeInfo {
  id: string;
  originalName: string;
  sizeBytes: number;
  status: 'uploaded' | 'parsed' | 'failed';
  parseError?: string;
  parsed?: ParsedResume;
  confirmedAt?: string;
  createdAt: string;
}

export interface LocationStatus {
  provider: 'google' | 'estimate';
  googleConfigured: boolean;
  travelMode: string;
  averageSpeedKmh: number;
  note: string;
}

export interface City {
  name: string;
  region: string;
  lat: number;
  lng: number;
}
