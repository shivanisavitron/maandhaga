import type { RouteObject } from 'react-router-dom'

export const routes: RouteObject[] = [
  { path: '/login', lazy: async () => ({ Component: (await import('./pages/LoginPage')).default }) },
  { path: '/register', lazy: async () => ({ Component: (await import('./pages/RegisterPage')).default }) },
  { path: '/forgot-password', lazy: async () => ({ Component: (await import('./pages/ForgotPasswordPage')).default }) },
  { path: '/reset-password', lazy: async () => ({ Component: (await import('./pages/ResetPasswordPage')).default }) },
]
