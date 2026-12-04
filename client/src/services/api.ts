/**
 * Axios instance used by every service.
 * - baseURL "/api" (proxied to the backend by Vite in development)
 * - attaches the JWT from localStorage
 * - on 401 clears the session and tells the app to show the login page
 */
import axios, { AxiosError } from 'axios';

export const TOKEN_KEY = 'gigsync_token';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && !url.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('gigsync:unauthorized'));
    }
    return Promise.reject(error);
  }
);

/** Unwraps { success, data } responses. */
export async function get<T>(url: string, params?: object): Promise<T> {
  const res = await api.get(url, { params });
  return res.data.data as T;
}
export async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.post(url, body);
  return res.data.data as T;
}
export async function put<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.put(url, body);
  return res.data.data as T;
}
export async function patch<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.patch(url, body);
  return res.data.data as T;
}
export async function del<T>(url: string): Promise<T> {
  const res = await api.delete(url);
  return res.data.data as T;
}

interface ErrorBody {
  error?: { message?: string; details?: { field: string; message: string }[] };
}

/** A user-friendly message for any error thrown by the API layer. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ErrorBody | undefined;
    if (body?.error?.message) return body.error.message;
    if (err.code === 'ECONNABORTED') return 'The request took too long. Please try again.';
    if (!err.response) return 'Cannot reach the GigSync server. Is the backend running?';
  }
  return err instanceof Error ? err.message : fallback;
}

/** Field-level validation errors: { "education.0.degree": "Degree is required" } */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!axios.isAxiosError(err)) return {};
  const details = (err.response?.data as ErrorBody | undefined)?.error?.details || [];
  return Object.fromEntries(details.filter((d) => d.field && d.message).map((d) => [d.field, d.message]));
}

export function errorDetails<T = unknown>(err: unknown): T | undefined {
  if (!axios.isAxiosError(err)) return undefined;
  return (err.response?.data as { error?: { details?: T } } | undefined)?.error?.details;
}
