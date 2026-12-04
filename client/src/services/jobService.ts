import { api, del, get, post, put } from './api';
import type {
  Applicant,
  ApplicationStatus,
  Candidate,
  JobDetails,
  JobListItem,
  JobSummary,
  MatchResult,
  RecommendationsResponse,
  Shift,
  ShiftRef,
  StudentApplication,
  TimeBlock,
} from '../types';

export interface JobSearchParams {
  q?: string;
  category?: string;
  city?: string;
  minWage?: number;
  remote?: 'true' | 'false';
  skills?: string;
  lat?: number;
  lng?: number;
  maxDistanceKm?: number;
  day?: number;
  sort?: 'newest' | 'wage' | 'distance';
  page?: number;
  limit?: number;
}

export interface JobSearchResponse {
  items: JobListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  origin: { lat: number; lng: number } | null;
  locationProvider: 'google' | 'estimate';
}

export interface ShiftInput extends TimeBlock {
  title?: string;
  capacity?: number;
}

export interface MyJob extends JobSummary {
  applicants: number;
  applicationsByStatus: Record<string, number>;
  shiftSlots: number;
  shiftSlotsFilled: number;
}

export interface ExtractedRequirements {
  requiredSkills: string[];
  minExperienceMonths: number | null;
  minEducationLevel: string | null;
  category: string;
  payType?: 'hourly' | 'monthly';
  hourlyWage?: number;
  monthlySalary?: number;
  suggestedShifts: ShiftInput[];
  notes: string[];
}

export const jobService = {
  search: (params: JobSearchParams) => get<JobSearchResponse>('/jobs', params),
  get: (id: string) => get<{ job: JobDetails; shifts: Shift[]; saved?: boolean; application?: { id: string; status: ApplicationStatus } | null }>(`/jobs/${id}`),
  mine: () => get<{ jobs: MyJob[] }>('/jobs/mine'),
  create: (body: Record<string, unknown>) => post<{ job: JobDetails & { id: string }; shifts: Shift[]; warnings: string[] }>('/jobs', body),
  update: (id: string, body: Record<string, unknown>) => put<{ job: JobDetails; warnings: string[] }>(`/jobs/${id}`, body),
  remove: (id: string) => del<{ message: string }>(`/jobs/${id}`),
  extract: (title: string, description: string) => post<ExtractedRequirements>('/jobs/extract-requirements', { title, description }),

  addShift: (jobId: string, body: ShiftInput) => post<{ shift: Shift }>(`/jobs/${jobId}/shifts`, body),
  updateShift: (id: string, body: ShiftInput) => put<{ shift: Shift }>(`/shifts/${id}`, body),
  removeShift: (id: string) => del<{ message: string }>(`/shifts/${id}`),
  myShifts: () =>
    get<{
      shifts: (Shift & { job: { id: string; title: string; companyName?: string; payType: string; hourlyWage?: number; monthlySalary?: number; currency?: string; city?: string } | null })[];
      upcoming: { shiftId: string; title: string; jobId: string; jobTitle: string; companyName?: string; date: string; startTime: string; endTime: string; hours: number }[];
    }>('/shifts/mine'),
  dropShift: (id: string) => post<{ message: string }>(`/shifts/${id}/drop`),

  recommendations: (refresh = false) => get<RecommendationsResponse>('/recommendations/jobs', refresh ? { refresh: 'true' } : undefined),
  match: (jobId: string) => get<{ match: MatchResult }>(`/recommendations/jobs/${jobId}`),
  candidates: (jobId: string) => get<{ job: { id: string; title: string }; candidates: Candidate[] }>(`/recommendations/candidates/${jobId}`),

  apply: (jobId: string, shiftIds: string[], coverLetter?: string) =>
    post<{ application: { id: string; status: ApplicationStatus; matchScore: number | null } }>('/applications', { jobId, shiftIds, coverLetter }),
  myApplications: () => get<{ applications: StudentApplication[] }>('/applications/mine'),
  withdraw: (id: string) => api.patch(`/applications/${id}/withdraw`).then((r) => r.data.data),
  respond: (id: string, accept: boolean) => post<{ application: { id: string; status: ApplicationStatus }; assignedShifts?: ShiftRef[] }>(`/applications/${id}/respond`, { accept }),
  applicants: (jobId: string, params: { status?: string; skill?: string; shiftId?: string; sort?: string }) =>
    get<{
      job: { id: string; title: string; requiredSkills: string[] };
      shifts: (ShiftRef & { capacity: number; filled: number })[];
      applications: Applicant[];
      aiUnavailable: boolean;
    }>(`/jobs/${jobId}/applications`, params),
  setStatus: (id: string, body: { status: 'shortlisted' | 'offered' | 'rejected'; note?: string; shiftIds?: string[] }) =>
    api.patch(`/applications/${id}/status`, body).then((r) => r.data.data),
  openApplicantResume: async (applicationId: string) => {
    const res = await api.get(`/applications/${applicationId}/resume`, { responseType: 'blob' });
    window.open(URL.createObjectURL(res.data as Blob), '_blank', 'noopener');
  },
};
