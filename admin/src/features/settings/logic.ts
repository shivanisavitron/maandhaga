import { EMAIL_PATTERN, httpsUrlError, linkUrlError, mediaUrlError } from './shared/validators'
import type { SettingItem, SettingsGroup, SettingsPayload } from './types'

/** What a form control holds: switches hold booleans, everything else text. */
export type DraftValue = string | boolean

/** Groups the Settings screen does not edit: the theme has its own editor (and would be clobbered from here). */
export const EXCLUDED_GROUPS = new Set(['theme'])

/** Settings shown but not editable, with the reason (no gateway exists behind online payments yet). */
export const READ_ONLY_SETTINGS: Record<string, string> = {
  'payments.online.enabled': 'Online payments are not connected yet, so this cannot be switched on.',
}

export function isEditable(s: SettingItem): boolean {
  return s.type !== 'JSON' && !(s.key in READ_ONLY_SETTINGS)
}

export function editableGroups(groups: SettingsGroup[]): SettingsGroup[] {
  return groups.filter((g) => !EXCLUDED_GROUPS.has(g.group) && g.settings.length > 0)
}

/** The control value that represents the saved value. */
export function toDraft(s: SettingItem): DraftValue {
  if (s.type === 'BOOLEAN') return s.value === true
  return s.value === null || s.value === undefined ? '' : String(s.value)
}

export function sameDraft(a: DraftValue, b: DraftValue): boolean {
  return typeof a === 'string' && typeof b === 'string' ? a.trim() === b.trim() : a === b
}

/** Client-side check that mirrors the API rules (the API stays the authority). Returns a message or null. */
export function validateSetting(s: SettingItem, raw: DraftValue): string | null {
  if (s.type === 'BOOLEAN') return null
  const text = String(raw).trim()
  switch (s.type) {
    case 'NUMBER':
    case 'INTEGER': {
      if (text === '') return 'Enter a number'
      const n = Number(text)
      if (!Number.isFinite(n)) return 'Must be a number'
      if (s.type === 'INTEGER' && !Number.isInteger(n)) return 'Must be a whole number'
      if (s.type === 'NUMBER' && !/^-?\d+(\.\d{1,2})?$/.test(text)) return 'Must have at most 2 decimal places'
      if (s.min !== undefined && n < s.min) return `Must be at least ${s.min}`
      if (s.max !== undefined && n > s.max) return `Must be at most ${s.max}`
      return null
    }
    case 'ENUM':
      return s.options?.includes(text) ? null : 'Choose one of the listed options'
    case 'EMAIL':
      if (text === '') return 'Enter an e-mail address'
      if (!EMAIL_PATTERN.test(text)) return 'Must be a valid e-mail address'
      break
    case 'MEDIA_URL':
      return mediaUrlError(text)
    case 'LINK_URL':
      return linkUrlError(text)
    case 'SOCIAL_URL':
      return httpsUrlError(text)
    default:
      break
  }
  if (s.maxLength !== undefined && text.length > s.maxLength) return `Must be at most ${s.maxLength} characters`
  return null
}

export function toPayloadValue(s: SettingItem, raw: DraftValue): number | boolean | string {
  if (s.type === 'BOOLEAN') return raw === true
  const text = String(raw).trim()
  if (s.type === 'NUMBER' || s.type === 'INTEGER') return Number(text)
  return text
}

/** Only the editable settings of the group whose edited value differs from the saved one. */
export function changedPayload(group: SettingsGroup, edits: Record<string, DraftValue>): SettingsPayload {
  const out: SettingsPayload = {}
  for (const s of group.settings) {
    if (!isEditable(s) || !(s.key in edits)) continue
    if (!sameDraft(edits[s.key], toDraft(s))) out[s.key] = toPayloadValue(s, edits[s.key])
  }
  return out
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Pending payment',
  PLACED: 'Placed',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
}

export function optionLabel(option: string): string {
  return STATUS_LABELS[option] ?? option
}
