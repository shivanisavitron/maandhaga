import type { AuthResponse } from '../types/api'
import { api } from './client'

export interface RegisterPayload {
  name: string
  email: string
  phone?: string
  password: string
}

export const authApi = {
  login: (email: string, password: string) => api.post<AuthResponse>('/auth/login', { email, password }),
  register: (payload: RegisterPayload) => api.post<AuthResponse>('/auth/register', payload),
  logout: () => api.post<null>('/auth/logout'),
  forgotPassword: (email: string) => api.post<null>('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) => api.post<null>('/auth/reset-password', { token, newPassword }),
}
