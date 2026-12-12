import { formatDiscount, formatMoney } from './formatMoney'
import { safeJsonLd } from './jsonLd'
import { pageWindow } from './pagination'
import { socialHref } from './social'
import { applyTheme } from './theme'
import { isInternalPath, isSafeHref, safeNextPath } from './url'

describe('formatMoney', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(formatMoney(1499)).toBe('₹1,499.00')
    expect(formatMoney(1234567.5)).toBe('₹12,34,567.50')
  })
  it('can drop the paise for whole amounts and tolerates missing values', () => {
    expect(formatMoney(1999, { compact: true })).toBe('₹1,999')
    expect(formatMoney(1999.5, { compact: true })).toBe('₹1,999.50')
    expect(formatMoney(undefined)).toBe('₹0.00')
  })
  it('formats discounts as rounded percentages and hides tiny ones', () => {
    expect(formatDiscount(33.36)).toBe('33% off')
    expect(formatDiscount(0.2)).toBeNull()
    expect(formatDiscount(undefined)).toBeNull()
  })
})

describe('url helpers', () => {
  it('accepts only the CMS link schemes', () => {
    expect(isSafeHref('/shop?x=1')).toBe(true)
    expect(isSafeHref('https://instagram.com/x')).toBe(true)
    expect(isSafeHref('mailto:hi@x.in')).toBe(true)
    expect(isSafeHref('tel:+919876543210')).toBe(true)
    expect(isSafeHref('javascript:alert(1)')).toBe(false)
    expect(isSafeHref('http://insecure.example')).toBe(false)
    expect(isSafeHref('//evil.example')).toBe(false)
    expect(isSafeHref('')).toBe(false)
  })
  it('treats only single-slash paths as internal', () => {
    expect(isInternalPath('/pages/about')).toBe(true)
    expect(isInternalPath('//evil.example')).toBe(false)
    expect(isInternalPath('https://x.in')).toBe(false)
  })
  it('only redirects to same-site pages after login', () => {
    expect(safeNextPath('/checkout')).toBe('/checkout')
    expect(safeNextPath('/product/x?size=M')).toBe('/product/x?size=M')
    expect(safeNextPath('https://evil.example')).toBe('/')
    expect(safeNextPath('//evil.example')).toBe('/')
    expect(safeNextPath('/login')).toBe('/')
    expect(safeNextPath(null, '/account')).toBe('/account')
  })
})

describe('safeJsonLd', () => {
  it('escapes the closing script tag', () => {
    const json = safeJsonLd({ name: '</script><script>alert(1)</script>' })
    expect(json).not.toContain('</script>')
    expect(JSON.parse(json).name).toBe('</script><script>alert(1)</script>')
  })
})

describe('pageWindow', () => {
  it('shows first, last and the neighbours of the current page with gaps', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3])
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10])
    expect(pageWindow(2, 10)).toEqual([1, 2, 3, null, 10])
  })
})

describe('socialHref', () => {
  it('skips empty and unsafe values and turns a WhatsApp number into a link', () => {
    expect(socialHref('instagram', '')).toBeNull()
    expect(socialHref('instagram', 'javascript:alert(1)')).toBeNull()
    expect(socialHref('facebook', 'https://facebook.com/maandhaga')).toBe('https://facebook.com/maandhaga')
    expect(socialHref('whatsapp', '+91 98765 43210')).toBe('https://wa.me/919876543210')
  })
})

describe('applyTheme', () => {
  it('maps the CMS colours to the Tailwind CSS variables and ignores invalid values', () => {
    const root = document.createElement('div')
    applyTheme({ white: '#FFFFFF', beige: '#EFE6D8', nude: 'red', charcoal: '#111111' }, root)
    expect(root.style.getPropertyValue('--color-brand-white')).toBe('#FFFFFF')
    expect(root.style.getPropertyValue('--color-beige')).toBe('#EFE6D8')
    expect(root.style.getPropertyValue('--color-charcoal')).toBe('#111111')
    expect(root.style.getPropertyValue('--color-nude')).toBe('')
    expect(root.style.getPropertyValue('--color-muted')).toBe('')
  })
})
