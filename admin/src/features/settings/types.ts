/** docs/api/cms.md: GET/PUT /admin/settings. Null fields are omitted by the API. */

export type SettingType = 'NUMBER' | 'INTEGER' | 'BOOLEAN' | 'TEXT' | 'EMAIL' | 'MEDIA_URL' | 'LINK_URL' | 'SOCIAL_URL' | 'ENUM' | 'JSON'

export type SettingValue = number | boolean | string | Record<string, unknown> | null

export interface SettingItem {
  key: string
  label: string
  type: SettingType
  value: SettingValue
  defaultValue?: SettingValue
  min?: number
  max?: number
  maxLength?: number
  options?: string[]
  publicValue: boolean
}

export interface SettingsGroup {
  group: string
  label: string
  settings: SettingItem[]
}

export interface SettingsView {
  groups: SettingsGroup[]
}

export type SettingsPayload = Record<string, number | boolean | string>
