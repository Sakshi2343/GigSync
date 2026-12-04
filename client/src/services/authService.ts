import { get, patch, post } from './api';
import type { Role, User } from '../types';

interface AuthResponse {
  token: string;
  user: User;
}

export const authService = {
  login: (email: string, password: string) => post<AuthResponse>('/auth/login', { email, password }),
  register: (body: { name: string; email: string; password: string; role: Role; companyName?: string }) =>
    post<AuthResponse>('/auth/register', body),
  me: () => get<{ user: User }>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    patch<{ message: string }>('/auth/password', { currentPassword, newPassword }),
};
