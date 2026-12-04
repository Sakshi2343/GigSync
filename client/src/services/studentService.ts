import { api, get, put } from './api';
import type { CalendarEvent, Completion, EarningsSummary, ResumeInfo, StudentProfileResponse, User } from '../types';

export interface StudentDashboard extends StudentProfileResponse {
  user: User;
  completion: Completion;
  stats: {
    totalApplications: number;
    applicationsByStatus: Record<string, number>;
    activeApplications: number;
    offers: number;
    hired: number;
    savedJobs: number;
    acceptedShifts: number;
  };
  upcomingShifts: (CalendarEvent & { jobTitle?: string; shiftId: string })[];
  academicWeek: CalendarEvent[];
  weekRange: { from: string; to: string };
  earnings: Pick<EarningsSummary, 'thisWeek' | 'typical' | 'currency'>;
}

export const studentService = {
  getProfile: () => get<StudentProfileResponse>('/students/me/profile'),
  updateProfile: (body: Record<string, unknown>) => put<StudentProfileResponse>('/students/me/profile', body),
  dashboard: () => get<StudentDashboard>('/students/me/dashboard'),

  uploadResume: async (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    form.append('resume', file);
    const res = await api.post('/resumes', form, {
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    });
    return res.data.data as { resume: ResumeInfo };
  },
  getResume: () => get<{ resume: ResumeInfo | null }>('/resumes/me'),
  openResumeFile: async () => {
    const res = await api.get('/resumes/me/file', { responseType: 'blob' });
    window.open(URL.createObjectURL(res.data as Blob), '_blank', 'noopener');
  },
};
