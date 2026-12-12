import { ApiError } from './client'

/** Human readable message for any thrown value. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export function errorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null
}

/** `fieldErrors` of a 400 VALIDATION_FAILED as { field: message }. Nested paths keep their dotted/indexed name. */
export function fieldErrorMap(error: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (error instanceof ApiError) {
    for (const fe of error.fieldErrors) if (!(fe.field in out)) out[fe.field] = fe.message
  }
  return out
}
