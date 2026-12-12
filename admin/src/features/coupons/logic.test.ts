import { couponRequest, couponToForm, couponValueLabel, emptyCouponForm, isoToLocalInput, localInputToIso, usageLabel, validateCoupon, type CouponForm } from './logic'
import type { AdminCoupon } from './types'

const valid: CouponForm = { ...emptyCouponForm, code: 'welcome10', value: '10' }

describe('validateCoupon', () => {
  it('accepts a minimal percent coupon', () => {
    expect(validateCoupon(valid)).toEqual({})
  })

  it('requires a code of 3 to 40 safe characters', () => {
    expect(validateCoupon({ ...valid, code: '' }).code).toBeDefined()
    expect(validateCoupon({ ...valid, code: 'ab' }).code).toBeDefined()
    expect(validateCoupon({ ...valid, code: 'has space' }).code).toBeDefined()
    expect(validateCoupon({ ...valid, code: 'SAVE-10_ok' }).code).toBeUndefined()
  })

  it('limits a percentage to 1..100 but lets a fixed amount exceed 100', () => {
    expect(validateCoupon({ ...valid, value: '0' }).value).toBeDefined()
    expect(validateCoupon({ ...valid, value: '101' }).value).toMatch(/between 1 and 100/)
    expect(validateCoupon({ ...valid, value: '10.555' }).value).toBeDefined()
    expect(validateCoupon({ ...valid, type: 'FIXED', value: '250' }).value).toBeUndefined()
    expect(validateCoupon({ ...valid, value: '' }).value).toMatch(/percentage/)
    expect(validateCoupon({ ...valid, type: 'FIXED', value: '' }).value).toMatch(/amount/)
  })

  it('validates the optional numbers', () => {
    expect(validateCoupon({ ...valid, maxDiscount: '0' }).maxDiscount).toBeDefined()
    expect(validateCoupon({ ...valid, maxDiscount: '300' }).maxDiscount).toBeUndefined()
    expect(validateCoupon({ ...valid, type: 'FIXED', value: '50', maxDiscount: 'abc' }).maxDiscount).toBeUndefined()
    expect(validateCoupon({ ...valid, minOrderAmount: '-5' }).minOrderAmount).toBeDefined()
    expect(validateCoupon({ ...valid, usageLimit: '0' }).usageLimit).toBeDefined()
    expect(validateCoupon({ ...valid, perUserLimit: '1.5' }).perUserLimit).toBeDefined()
    expect(validateCoupon({ ...valid, usageLimit: '100', perUserLimit: '1' })).toEqual({})
  })

  it('requires the expiry to be after the start', () => {
    expect(validateCoupon({ ...valid, startsAt: '2026-12-01T10:00', expiresAt: '2026-11-01T10:00' }).expiresAt).toMatch(/after the start/)
    expect(validateCoupon({ ...valid, startsAt: '2026-12-01T10:00', expiresAt: '2026-12-01T10:00' }).expiresAt).toBeDefined()
    expect(validateCoupon({ ...valid, startsAt: '2026-11-01T10:00', expiresAt: '2026-12-01T10:00' })).toEqual({})
  })
})

describe('couponRequest', () => {
  it('upper-cases the code and sends null for empty optional fields', () => {
    expect(couponRequest(valid)).toEqual({
      code: 'WELCOME10',
      description: null,
      type: 'PERCENT',
      value: 10,
      maxDiscount: null,
      minOrderAmount: 0,
      startsAt: null,
      expiresAt: null,
      usageLimit: null,
      perUserLimit: null,
      enabled: true,
    })
  })

  it('drops the max discount of a FIXED coupon', () => {
    expect(couponRequest({ ...valid, type: 'FIXED', value: '150', maxDiscount: '300' }).maxDiscount).toBeNull()
    expect(couponRequest({ ...valid, maxDiscount: '300' }).maxDiscount).toBe(300)
  })

  it('converts dates to ISO instants and the limits to numbers', () => {
    const body = couponRequest({ ...valid, startsAt: '2026-11-01T10:30', expiresAt: '2026-12-31T23:59', usageLimit: '100', perUserLimit: '2', minOrderAmount: '999', description: ' Launch ' })
    expect(body.startsAt).toBe(new Date('2026-11-01T10:30').toISOString())
    expect(body.expiresAt).toBe(new Date('2026-12-31T23:59').toISOString())
    expect(body).toMatchObject({ usageLimit: 100, perUserLimit: 2, minOrderAmount: 999, description: 'Launch' })
  })
})

describe('date conversion', () => {
  it('round-trips an instant through the datetime-local value', () => {
    const iso = '2026-12-31T18:29:00.000Z'
    expect(localInputToIso(isoToLocalInput(iso))).toBe(iso)
  })

  it('treats empty and invalid input as no date', () => {
    expect(localInputToIso('')).toBeNull()
    expect(localInputToIso('not a date')).toBeNull()
    expect(isoToLocalInput(undefined)).toBe('')
    expect(isoToLocalInput('garbage')).toBe('')
  })
})

describe('labels and form mapping', () => {
  const coupon: AdminCoupon = {
    id: 5,
    code: 'WELCOME10',
    description: '10% off',
    type: 'PERCENT',
    value: 10,
    maxDiscount: 300,
    minOrderAmount: 999,
    usageLimit: 100,
    usedCount: 12,
    enabled: false,
    status: 'DISABLED',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  }

  it('describes the discount and the usage', () => {
    const money = (n: number) => `Rs ${n}`
    expect(couponValueLabel(coupon, money)).toBe('10% off, up to Rs 300')
    expect(couponValueLabel({ type: 'FIXED', value: 150 }, money)).toBe('Rs 150 off')
    expect(usageLabel(coupon)).toBe('12 / 100')
    expect(usageLabel({ usedCount: 3 })).toBe('3 / unlimited')
  })

  it('loads an existing coupon into the form and back into an identical request', () => {
    const form = couponToForm(coupon)
    expect(form).toMatchObject({ code: 'WELCOME10', value: '10', maxDiscount: '300', minOrderAmount: '999', usageLimit: '100', perUserLimit: '', startsAt: '', enabled: false })
    expect(couponRequest(form)).toMatchObject({ code: 'WELCOME10', value: 10, maxDiscount: 300, minOrderAmount: 999, usageLimit: 100, perUserLimit: null, enabled: false })
  })
})
