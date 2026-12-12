import { errorCode, errorMessage, fieldErrorMap } from '../../../api/errors'
import { cmsErrorMessage } from './cmsError'

export interface SplitErrors<K extends string> {
  /** Messages to show next to the matching form fields. */
  fields: Partial<Record<K, string>>
  /** Message for a form-level banner, or null when everything was attached to a field. */
  banner: string | null
}

/**
 * Splits a failed save into per-field messages (`fieldErrors` of a 400 and API codes such as `SLUG_TAKEN`
 * listed in `codeFields`) and whatever is left for a banner.
 */
export function splitServerErrors<K extends string>(error: unknown, fields: readonly K[], codeFields: Record<string, K> = {}): SplitErrors<K> {
  const code = errorCode(error)
  if (code && codeFields[code]) return { fields: { [codeFields[code]]: errorMessage(error) } as Partial<Record<K, string>>, banner: null }
  const map = fieldErrorMap(error)
  const out: Partial<Record<K, string>> = {}
  const leftover: string[] = []
  for (const [field, message] of Object.entries(map)) {
    if ((fields as readonly string[]).includes(field)) out[field as K] = message
    else leftover.push(`${field}: ${message}`)
  }
  if (leftover.length > 0) return { fields: out, banner: `${cmsErrorMessage(error)} (${leftover.join('; ')})` }
  if (Object.keys(out).length > 0) return { fields: out, banner: null }
  return { fields: out, banner: cmsErrorMessage(error) }
}
