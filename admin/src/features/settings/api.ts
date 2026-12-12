import { api } from '../../api/client'
import type { SettingsPayload, SettingsView } from './types'

export const settingsApi = {
  get: (signal?: AbortSignal) => api.get<SettingsView>('/admin/settings', undefined, signal),
  /** Batch update, all-or-nothing; the response has the same shape as `get`. */
  update: (values: SettingsPayload) => api.put<SettingsView>('/admin/settings', { values }),
}
