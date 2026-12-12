import { api } from '../../api/client'
import { linkUrlError } from '../settings/shared/validators'

export type MenuGroup = 'HEADER' | 'FOOTER_SHOP' | 'FOOTER_HELP' | 'FOOTER_COMPANY' | 'SOCIAL'

export const MENU_GROUPS: { value: MenuGroup; label: string; hint: string }[] = [
  { value: 'HEADER', label: 'Header', hint: 'The main navigation at the top of every page.' },
  { value: 'FOOTER_SHOP', label: 'Footer: Shop', hint: 'The "Shop" column in the footer.' },
  { value: 'FOOTER_HELP', label: 'Footer: Help', hint: 'The "Help" column in the footer, for example shipping and returns.' },
  { value: 'FOOTER_COMPANY', label: 'Footer: Company', hint: 'The "Company" column in the footer.' },
  { value: 'SOCIAL', label: 'Social', hint: 'Social media links.' },
]

/** docs/api/cms.md, Menus. */
export interface MenuItem {
  id: number
  menu: MenuGroup
  label: string
  url: string
  sortOrder: number
  active: boolean
  openInNewTab: boolean
  updatedAt: string
}

export interface MenuItemRequest {
  menu: MenuGroup
  label: string
  url: string
  sortOrder?: number | null
  active: boolean
  openInNewTab: boolean
}

export const menusApi = {
  list: (menu: MenuGroup, signal?: AbortSignal) => api.get<MenuItem[]>('/admin/cms/menus', { menu }, signal),
  create: (input: MenuItemRequest) => api.post<MenuItem>('/admin/cms/menus', input),
  update: (id: number, input: MenuItemRequest) => api.put<MenuItem>(`/admin/cms/menus/${id}`, input),
  remove: (id: number) => api.delete<null>(`/admin/cms/menus/${id}`),
  reorder: (menu: MenuGroup, ids: number[]) => api.put<MenuItem[]>('/admin/cms/menus/reorder', { menu, ids }),
}

export function requestFrom(m: MenuItem, overrides: Partial<MenuItemRequest> = {}): MenuItemRequest {
  return { menu: m.menu, label: m.label, url: m.url, sortOrder: null, active: m.active, openInNewTab: m.openInNewTab, ...overrides }
}

export interface MenuForm {
  label: string
  url: string
  active: boolean
  openInNewTab: boolean
}

export type MenuErrors = Partial<Record<'label' | 'url', string>>

export function validateMenuItem(f: MenuForm): MenuErrors {
  const e: MenuErrors = {}
  if (!f.label.trim()) e.label = 'Label is required'
  else if (f.label.trim().length > 100) e.label = 'At most 100 characters'
  if (!f.url.trim()) e.url = 'Link is required'
  else {
    const m = linkUrlError(f.url)
    if (m) e.url = m
    else if (f.url.trim().length > 500) e.url = 'At most 500 characters'
  }
  return e
}
