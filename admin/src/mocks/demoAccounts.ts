/** The demo logins of the mock API (seeded in seed.ts). Kept import-free so the login hint stays tiny. */
export const DEMO_PASSWORD = 'Demo@12345'

export const DEMO_ACCOUNTS = [
  { role: 'SUPER_ADMIN', label: 'Super admin', email: 'superadmin@maandhaga.demo', note: 'Everything, including settings, theme, CMS and users.' },
  { role: 'ADMIN', label: 'Admin', email: 'admin@maandhaga.demo', note: 'Catalogue, orders and customers. No CMS, settings or users.' },
] as const
