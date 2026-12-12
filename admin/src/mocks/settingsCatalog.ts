/** The editable business settings (docs/PLAN.md section 4, docs/api/cms.md): key, type, limits, default and public flag. */
import type { SettingItem, SettingValue, SettingsGroup } from '../features/settings/types'

interface Def extends Omit<SettingItem, 'value'> {
  group: string
}

const def = (group: string, d: Omit<Def, 'group' | 'publicValue'> & { publicValue?: boolean }): Def => ({ group, publicValue: false, ...d })

export const GROUP_LABELS: Record<string, string> = {
  shipping: 'Shipping',
  cod: 'Cash on delivery',
  payments: 'Payments',
  returns: 'Returns',
  cancellation: 'Cancellation',
  tax: 'Tax (GST)',
  checkout: 'Checkout',
  inventory: 'Inventory',
  brand: 'Brand',
  theme: 'Theme',
  announcement: 'Announcement bar',
  contact: 'Contact',
  social: 'Social links',
  seo: 'SEO defaults',
  newsletter: 'Newsletter block',
}

export const DEFAULT_THEME = { white: '#FFFFFF', beige: '#F5F0E8', nude: '#D8C3B0', charcoal: '#252525', muted: '#777777' }

export const SETTING_DEFS: Def[] = [
  def('shipping', { key: 'shipping.freeThreshold', label: 'Free shipping above (INR)', type: 'NUMBER', defaultValue: 1999, min: 0, max: 1000000, publicValue: true }),
  def('shipping', { key: 'shipping.flatRate', label: 'Flat shipping rate (INR)', type: 'NUMBER', defaultValue: 99, min: 0, max: 100000, publicValue: true }),
  def('cod', { key: 'cod.enabled', label: 'Offer cash on delivery', type: 'BOOLEAN', defaultValue: true, publicValue: true }),
  def('cod', { key: 'cod.fee', label: 'Cash on delivery fee (INR)', type: 'NUMBER', defaultValue: 49, min: 0, max: 100000, publicValue: true }),
  def('cod', { key: 'cod.maxOrderAmount', label: 'Largest cash on delivery order (INR)', type: 'NUMBER', defaultValue: 10000, min: 0, max: 10000000, publicValue: true }),
  def('payments', { key: 'payments.online.enabled', label: 'Offer online payments', type: 'BOOLEAN', defaultValue: false, publicValue: true }),
  def('returns', { key: 'returns.windowDays', label: 'Return window (days after delivery)', type: 'INTEGER', defaultValue: 7, min: 0, max: 90, publicValue: true }),
  def('cancellation', {
    key: 'cancellation.customerAllowedUntil',
    label: 'Customers may cancel up to status',
    type: 'ENUM',
    defaultValue: 'PROCESSING',
    options: ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PROCESSING'],
  }),
  def('tax', { key: 'tax.pricesInclusive', label: 'Prices include GST', type: 'BOOLEAN', defaultValue: true, publicValue: true }),
  def('tax', { key: 'tax.gstRatePercent', label: 'GST rate (%)', type: 'NUMBER', defaultValue: 5, min: 0, max: 100, publicValue: true }),
  def('checkout', { key: 'checkout.maxQtyPerItem', label: 'Largest quantity per item', type: 'INTEGER', defaultValue: 10, min: 1, max: 99 }),
  def('inventory', { key: 'inventory.lowStockThreshold', label: 'Low-stock alert level (units)', type: 'INTEGER', defaultValue: 5, min: 0, max: 1000 }),
  def('brand', { key: 'brand.name', label: 'Brand name', type: 'TEXT', defaultValue: 'MAANDHAGA', maxLength: 100, publicValue: true }),
  def('brand', { key: 'brand.tagline', label: 'Tagline', type: 'TEXT', defaultValue: 'Elegance Woven in Tradition.', maxLength: 200, publicValue: true }),
  def('brand', { key: 'brand.logoUrl', label: 'Logo', type: 'MEDIA_URL', defaultValue: '/placeholders/logo.svg', publicValue: true }),
  def('brand', { key: 'brand.faviconUrl', label: 'Favicon', type: 'MEDIA_URL', defaultValue: '/placeholders/favicon.svg', publicValue: true }),
  def('theme', { key: 'theme.colors', label: 'Theme colours', type: 'JSON', defaultValue: DEFAULT_THEME, publicValue: true }),
  def('announcement', { key: 'announcement.enabled', label: 'Show the announcement bar', type: 'BOOLEAN', defaultValue: true, publicValue: true }),
  def('announcement', { key: 'announcement.text', label: 'Announcement text', type: 'TEXT', defaultValue: 'Free shipping on orders above ₹1,999', maxLength: 200, publicValue: true }),
  def('announcement', { key: 'announcement.link', label: 'Announcement link', type: 'LINK_URL', defaultValue: '/shop', publicValue: true }),
  def('contact', { key: 'contact.email', label: 'Contact e-mail', type: 'EMAIL', defaultValue: 'hello@maandhaga.example', maxLength: 150, publicValue: true }),
  def('contact', { key: 'contact.phone', label: 'Contact phone', type: 'TEXT', defaultValue: '+91 98765 43210', maxLength: 30, publicValue: true }),
  def('contact', { key: 'contact.address', label: 'Address', type: 'TEXT', defaultValue: '12 Weavers Lane, Jaipur, Rajasthan 302001', maxLength: 500, publicValue: true }),
  def('social', { key: 'social.instagram', label: 'Instagram', type: 'SOCIAL_URL', defaultValue: 'https://instagram.com/maandhaga', publicValue: true }),
  def('social', { key: 'social.facebook', label: 'Facebook', type: 'SOCIAL_URL', defaultValue: '', publicValue: true }),
  def('social', { key: 'social.pinterest', label: 'Pinterest', type: 'SOCIAL_URL', defaultValue: 'https://pinterest.com/maandhaga', publicValue: true }),
  def('social', { key: 'social.youtube', label: 'YouTube', type: 'SOCIAL_URL', defaultValue: '', publicValue: true }),
  def('social', { key: 'social.whatsapp', label: 'WhatsApp', type: 'SOCIAL_URL', defaultValue: '', publicValue: true }),
  def('seo', { key: 'seo.defaultTitle', label: 'Default page title', type: 'TEXT', defaultValue: 'MAANDHAGA | Elegance Woven in Tradition', maxLength: 200, publicValue: true }),
  def('seo', {
    key: 'seo.defaultDescription',
    label: 'Default page description',
    type: 'TEXT',
    defaultValue: 'Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.',
    maxLength: 400,
    publicValue: true,
  }),
  def('newsletter', { key: 'newsletter.title', label: 'Block title', type: 'TEXT', defaultValue: 'Join the MAANDHAGA circle', maxLength: 120, publicValue: true }),
  def('newsletter', {
    key: 'newsletter.subtitle',
    label: 'Block subtitle',
    type: 'TEXT',
    defaultValue: 'Be the first to know about new arrivals, festive edits and private sales.',
    maxLength: 300,
    publicValue: true,
  }),
]

export const DEF_BY_KEY = new Map(SETTING_DEFS.map((d) => [d.key, d]))

export function defaultSettings(): Record<string, SettingValue> {
  return Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d.defaultValue ?? null]))
}

/** The grouped view of GET /admin/settings, built from the stored values. */
export function settingsView(values: Record<string, SettingValue>): { groups: SettingsGroup[] } {
  const groups: SettingsGroup[] = []
  for (const d of SETTING_DEFS) {
    let group = groups.find((g) => g.group === d.group)
    if (!group) {
      group = { group: d.group, label: GROUP_LABELS[d.group] ?? d.group, settings: [] }
      groups.push(group)
    }
    const { group: _group, ...item } = d
    void _group
    group.settings.push({ ...item, value: d.key in values ? values[d.key] : (d.defaultValue ?? null) })
  }
  return { groups }
}

export function num(values: Record<string, SettingValue>, key: string): number {
  const v = values[key] ?? DEF_BY_KEY.get(key)?.defaultValue
  return typeof v === 'number' ? v : Number(v ?? 0)
}

export function bool(values: Record<string, SettingValue>, key: string): boolean {
  const v = values[key] ?? DEF_BY_KEY.get(key)?.defaultValue
  return v === true
}

export function text(values: Record<string, SettingValue>, key: string): string {
  const v = values[key] ?? DEF_BY_KEY.get(key)?.defaultValue
  return typeof v === 'string' ? v : ''
}
