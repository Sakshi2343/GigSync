import { api, del, get, patch, post } from './api';
import type { City, EarningsSummary, JobSummary, LatLng, LocationStatus, Notification } from '../types';

export const savedJobService = {
  list: () => get<{ items: { savedAt: string; job: JobSummary }[] }>('/saved-jobs'),
  save: (jobId: string) => post(`/saved-jobs/${jobId}`),
  unsave: (jobId: string) => del(`/saved-jobs/${jobId}`),
};

export const notificationService = {
  list: (params: { unread?: 'true'; page?: number } = {}) =>
    get<{ items: Notification[]; total: number; unread: number; page: number; limit: number }>('/notifications', params),
  unreadCount: () => get<{ unread: number }>('/notifications/unread-count'),
  markRead: (id: string) => patch(`/notifications/${id}/read`),
  markAllRead: () => patch('/notifications/read-all'),
};

export const earningsService = {
  summary: () => get<EarningsSummary>('/earnings/summary'),
  estimate: (hourlyWage: number, hoursPerWeek: number) =>
    post<{ weeklyEarnings: number; monthlyEarnings: number; formula: string }>('/earnings/estimate', { hourlyWage, hoursPerWeek }),
};

export const locationService = {
  status: () => get<LocationStatus>('/location/status'),
  cities: () => get<{ cities: City[] }>('/location/cities'),
  geocode: (address: string) =>
    get<{ lat: number; lng: number; formattedAddress: string; city?: string; source: string; approximate?: boolean }>('/location/geocode', { address }),
  staticMap: async (center: LatLng, markers: LatLng[]) => {
    const res = await api.get('/location/static-map', {
      params: { lat: center.lat, lng: center.lng, markers: markers.map((m) => `${m.lat},${m.lng}`).join(';') },
      responseType: 'blob',
    });
    return URL.createObjectURL(res.data as Blob);
  },
};

export const contactService = {
  send: (body: { name: string; email: string; subject?: string; message: string }) => post<{ message: string }>('/contact', body),
};
