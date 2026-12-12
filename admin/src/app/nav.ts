import type { NavItem } from './navTypes'

/**
 * Every `features/<name>/nav.ts` exports `navItems: NavItem[]`. They are collected here, so a feature task
 * only edits its own folder; the sidebar filters them by role.
 */
const modules = import.meta.glob<{ navItems?: NavItem[] }>('../features/*/nav.ts', { eager: true })

export const allNavItems: NavItem[] = Object.values(modules).flatMap((m) => m.navItems ?? [])
