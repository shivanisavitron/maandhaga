import type { AuthResponse } from '../types/api'
import { api } from './client'

export const authApi = {
  login: (email: string, password: string) => api.post<AuthResponse>('/auth/login', { email, password }),
  logout: () => api.post<null>('/auth/logout'),
}
