import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { errorCode, errorMessage, fieldErrorMap } from '../api/errors'

/**
 * Show a failed save next to the fields it is about. `fieldErrors` of a 400 and API error codes listed in
 * `codeFields` (e.g. `SLUG_TAKEN: 'slug'`) are set on the matching fields. Returns the message to show in a
 * form-level banner, or null when everything could be attached to a field.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  codeFields: Record<string, string> = {},
): string | null {
  const code = errorCode(error)
  if (code && codeFields[code]) {
    setError(codeFields[code] as Path<T>, { type: 'server', message: errorMessage(error) })
    return null
  }
  const leftover: string[] = []
  for (const [field, message] of Object.entries(fieldErrorMap(error))) {
    if (fields.includes(field)) setError(field as Path<T>, { type: 'server', message })
    else leftover.push(`${field}: ${message}`)
  }
  const matchedAny = Object.keys(fieldErrorMap(error)).length > leftover.length
  if (leftover.length > 0) return `${errorMessage(error)} (${leftover.join('; ')})`
  return matchedAny ? null : errorMessage(error)
}

/** `""` -> null, otherwise the trimmed text (for optional text fields sent to the API). */
export function blankToNull(text: string | undefined | null): string | null {
  const t = (text ?? '').trim()
  return t === '' ? null : t
}

/** True for "12", "1,499" or "1499.50" with at most 2 decimals and a value above 0. */
export function isPositiveMoney(text: string): boolean {
  const t = text.trim().replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return false
  return Number(t) > 0
}
