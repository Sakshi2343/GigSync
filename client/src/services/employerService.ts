import { get, put } from './api';
import type { EmployerProfile, User } from '../types';

export interface EmployerDashboard {
  profile: { companyName: string; industry?: string; city?: string } | null;
  stats: {
    activeJobs: number;
    totalJobs: number;
    totalApplicants: number;
    pending: number;
    shortlisted: number;
    offered: number;
    hired: number;
    rejected: number;
    shiftSlots: number;
    shiftSlotsFilled: number;
  };
  jobs: { id: string; title: string; status: string; category: string; createdAt: string; applicants: number; pending: number }[];
  recentApplications: {
    id: string;
    status: string;
    createdAt: string;
    matchScore: number | null;
    studentName: string;
    jobId: string | null;
    jobTitle: string;
  }[];
}

interface EmployerProfileResponse {
  user: User;
  profile: EmployerProfile;
  warnings?: string[];
}

export const employerService = {
  getProfile: () => get<EmployerProfileResponse>('/employers/me/profile'),
  updateProfile: (body: Record<string, unknown>) => put<EmployerProfileResponse>('/employers/me/profile', body),
  dashboard: () => get<EmployerDashboard>('/employers/me/dashboard'),
};
