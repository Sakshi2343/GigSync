import { del, get, post, put } from './api';
import type { AcademicEntry, AvailabilityEntry, ShiftConflict, WeekResponse } from '../types';

export type AcademicInput = Omit<AcademicEntry, '_id' | 'isMandatory'> & { isMandatory?: boolean };
export type AvailabilityInput = Omit<AvailabilityEntry, '_id'>;

export const scheduleService = {
  academic: () => get<{ items: AcademicEntry[] }>('/schedule/academic'),
  addAcademic: (body: AcademicInput) => post<{ item: AcademicEntry }>('/schedule/academic', body),
  updateAcademic: (id: string, body: AcademicInput) => put<{ item: AcademicEntry }>(`/schedule/academic/${id}`, body),
  removeAcademic: (id: string) => del(`/schedule/academic/${id}`),

  availability: () => get<{ items: AvailabilityEntry[] }>('/schedule/availability'),
  addAvailability: (body: AvailabilityInput) => post<{ item: AvailabilityEntry }>('/schedule/availability', body),
  updateAvailability: (id: string, body: AvailabilityInput) => put<{ item: AvailabilityEntry }>(`/schedule/availability/${id}`, body),
  removeAvailability: (id: string) => del(`/schedule/availability/${id}`),

  week: (start?: string) => get<WeekResponse>('/schedule/week', start ? { start } : undefined),
  conflicts: () => get<{ conflicts: ShiftConflict[] }>('/schedule/conflicts'),
};
