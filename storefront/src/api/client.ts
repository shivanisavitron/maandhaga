import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope, AuthResponse, FieldError } from '../types/api'

/** Normalised error thrown by every API call: HTTP status, stable `code`, message and per-field errors. */
export class ApiError extends Error {
  status: number
  code: string
  fieldErrors: FieldError[]

  constructor(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

const base = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/$/, '')
export const API_ORIGIN = base
export const API_BASE = `${base}/api/v1`

/** The session lives in memory only (Redux); the refresh token is an HttpOnly cookie. Wired in app/session.ts. */
export interface SessionHandlers {
  getToken: () => string | null
  /** Called after every successful silent refresh (token rotation). */
  onRefreshed: (auth: AuthResponse) => void
  /** Called when a refresh fails in the middle of a session: the user has to sign in again. */
  onSessionExpired: () => void
}

let handlers: SessionHandlers = {
  getToken: () => null,
  onRefreshed: () => undefined,
  onSessionExpired: () => undefined,
}

export function configureSession(next: SessionHandlers): void {
  handlers = next
}

const common = { baseURL: API_BASE, withCredentials: true, headers: { Accept: 'application/json' } }
/** Interceptor-free instance, used for /auth/refresh so it can never recurse. */
const bare = axios.create(common)
export const http = axios.create(common)

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isAxiosError(error)) {
    const res = (error as AxiosError<ApiEnvelope<unknown>>).response
    if (!res) {
      const aborted = error.code === 'ERR_CANCELED'
      return new ApiError(
        0,
        aborted ? 'CANCELED' : 'NETWORK_ERROR',
        aborted ? 'Request cancelled.' : 'Cannot reach the server. Check your connection and try again.',
      )
    }
    const body = res.data
    const err = body && typeof body === 'object' ? body.error : null
    return new ApiError(
      res.status,
      err?.code ?? `HTTP_${res.status}`,
      err?.message ?? (res.status >= 500 ? 'Something went wrong on the server.' : `Request failed (${res.status}).`),
      err?.fieldErrors ?? [],
    )
  }
  return new ApiError(0, 'UNKNOWN', error instanceof Error ? error.message : 'Unexpected error.')
}

function unwrapEnvelope<T>(body: ApiEnvelope<T> | undefined, status: number): T {
  if (!body || typeof body !== 'object' || !('success' in body)) {
    throw new ApiError(status, 'BAD_RESPONSE', 'The server sent an unexpected response.')
  }
  if (!body.success) {
    throw new ApiError(status, body.error?.code ?? 'ERROR', body.error?.message ?? 'Request failed.', body.error?.fieldErrors ?? [])
  }
  return body.data as T
}

let refreshing: Promise<AuthResponse> | null = null

/**
 * Silent refresh through the HttpOnly cookie. SINGLE-FLIGHT: a refresh token is rotated on every use and re-using a
 * rotated one revokes the whole session family, so concurrent callers share one request.
 */
export function refreshSession(): Promise<AuthResponse> {
  if (!refreshing) {
    refreshing = bare
      .post<ApiEnvelope<AuthResponse>>('/auth/refresh')
      .then((res) => unwrapEnvelope(res.data, res.status))
      .then((auth) => {
        handlers.onRefreshed(auth)
        return auth
      })
      .catch((e: unknown) => {
        throw toApiError(e)
      })
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean
  _tokenUsed?: string | null
}

http.interceptors.request.use((config) => {
  const token = handlers.getToken()
  ;(config as RetriableConfig)._tokenUsed = token
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

http.interceptors.response.use(
  (res) => res,
  async (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && error.config) {
      const cfg = error.config as RetriableConfig
      const isAuthCall = (cfg.url ?? '').startsWith('/auth/')
      // Anonymous visitors (no token was sent) never trigger a refresh: they simply are not signed in.
      if (!isAuthCall && !cfg._retried && cfg._tokenUsed) {
        cfg._retried = true
        try {
          // Another request may already have refreshed the token while this one was in flight.
          const current = handlers.getToken()
          if (!current || current === cfg._tokenUsed) await refreshSession()
        } catch (e) {
          const apiErr = toApiError(e)
          // The refresh endpoint answered 401/403: the session is over. (Network errors are not.)
          if (apiErr.status === 401 || apiErr.status === 403) handlers.onSessionExpired()
          throw apiErr
        }
        return http.request(cfg)
      }
      // Still 401 after a fresh token: the account was blocked or the session revoked.
      if (!isAuthCall && cfg._retried) handlers.onSessionExpired()
    }
    throw toApiError(error)
  },
)

export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await http.request<ApiEnvelope<T>>(config)
  return unwrapEnvelope(res.data, res.status)
}

export const api = {
  get: <T>(url: string, params?: object, signal?: AbortSignal) => request<T>({ method: 'GET', url, params, signal }),
  post: <T>(url: string, data?: unknown) => request<T>({ method: 'POST', url, data }),
  put: <T>(url: string, data?: unknown) => request<T>({ method: 'PUT', url, data }),
  patch: <T>(url: string, data?: unknown) => request<T>({ method: 'PATCH', url, data }),
  delete: <T>(url: string) => request<T>({ method: 'DELETE', url }),
}

/** Drop undefined/null/empty values and join arrays with commas, so they are not sent as empty query parameters. */
export function cleanParams(params: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) {
      if (v.length > 0) out[k] = v.join(',')
      continue
    }
    out[k] = v as string | number | boolean
  }
  return out
}
