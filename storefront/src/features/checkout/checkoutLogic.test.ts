import { codOption, orderOf, quoteOf } from '../../test/commerceFixtures'
import type { PaymentOption } from '../../types/checkout'
import { addressSchema, isValidIndianPhone, isValidPincode, normalizePhone, toAddressInput } from './addressSchema'
import { checkoutErrorMessage, needsCartRefresh } from './checkoutErrors'
import { INDIAN_STATES } from './indianStates'
import { attemptFingerprint, failureEndsAttempt, keyForAttempt, newIdempotencyKey } from './idempotency'
import { paymentChoices, resolveMethod, unavailableReason } from './paymentOptions'
import reducer, { checkoutActions } from './slice'
import { fromOrder, fromQuote } from './summaryModel'

const validAddress = {
  fullName: 'Asha Verma',
  phone: '98765 43210',
  line1: '12 MG Road',
  line2: '',
  landmark: '',
  city: 'Jaipur',
  state: 'Rajasthan',
  pincode: '302001',
  type: 'HOME' as const,
  isDefault: false,
}

describe('Indian phone and pincode rules', () => {
  it('accepts 10-digit mobiles starting 6-9 in the usual notations', () => {
    for (const ok of ['9876543210', '98765 43210', '+91 98765 43210', '+919876543210', '919876543210', '09876543210', '98765-43210', '6000000000']) {
      expect(isValidIndianPhone(ok), ok).toBe(true)
    }
  })

  it('rejects short, long, landline-like and non-numeric numbers', () => {
    for (const bad of ['', '12345', '5876543210', '98765432101', '9876 54321', 'abcdefghij', '+1 9876543210']) {
      expect(isValidIndianPhone(bad), bad).toBe(false)
    }
  })

  it('normalises to the bare 10 digits', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('9876543210')
    expect(normalizePhone('09876543210')).toBe('9876543210')
  })

  it('accepts only 6-digit pincodes not starting with 0', () => {
    expect(isValidPincode('302001')).toBe(true)
    expect(isValidPincode(' 110001 ')).toBe(true)
    for (const bad of ['', '012345', '30200', '3020011', '30200a']) expect(isValidPincode(bad), bad).toBe(false)
  })
})

describe('address schema', () => {
  it('accepts a complete address and builds the API body (trimmed, bare phone, empty optionals dropped)', () => {
    const parsed = addressSchema.safeParse({ ...validAddress, fullName: '  Asha Verma ' })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(toAddressInput(parsed.data)).toEqual({
      fullName: 'Asha Verma',
      phone: '9876543210',
      line1: '12 MG Road',
      line2: undefined,
      landmark: undefined,
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
      type: 'HOME',
      isDefault: false,
    })
  })

  it('reports an inline message per invalid field', () => {
    const parsed = addressSchema.safeParse({ ...validAddress, fullName: '', phone: '12345', line1: '', city: '', state: '', pincode: '12' })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    // The first issue of a field is the one the form shows.
    const messages: Record<string, string> = {}
    for (const issue of parsed.error.issues) messages[String(issue.path[0])] ??= issue.message
    expect(messages).toMatchObject({
      fullName: 'Enter the recipient name',
      phone: 'Enter a valid 10-digit Indian mobile number',
      line1: 'Enter the house number and street',
      city: 'Enter the city',
      state: 'Select a state',
      pincode: 'Enter a valid 6-digit PIN code',
    })
  })

  it('only knows real states and union territories', () => {
    expect(INDIAN_STATES).toContain('Tamil Nadu')
    expect(INDIAN_STATES).toContain('Delhi')
    expect(INDIAN_STATES).toHaveLength(36)
    expect(addressSchema.safeParse({ ...validAddress, state: 'Atlantis' }).success).toBe(false)
  })
})

describe('idempotency keys', () => {
  it('generates keys the API accepts (1-100 chars of letters, digits . _ : -), a new one each time', () => {
    const a = newIdempotencyKey()
    const b = newIdempotencyKey()
    expect(a).toMatch(/^[A-Za-z0-9._:-]{1,100}$/)
    expect(a).not.toBe(b)
  })

  it('reuses the stored key for the same checkout and creates a new one when it changed', () => {
    let n = 0
    const make = () => `key-${++n}`
    const fp = attemptFingerprint(1, 'COD', 'note')
    const first = keyForAttempt(null, fp, make)
    expect(first).toEqual({ key: 'key-1', fingerprint: fp })
    expect(keyForAttempt(first, fp, make)).toBe(first)
    expect(keyForAttempt(first, attemptFingerprint(2, 'COD', 'note'), make).key).toBe('key-2')
    expect(keyForAttempt(first, attemptFingerprint(1, 'COD', 'other note'), make).key).toBe('key-3')
    // The note is compared trimmed: stray whitespace is not a different order.
    expect(attemptFingerprint(1, 'COD', ' note ')).toBe(fp)
  })

  it('ends an attempt only for answers that mean the order was refused', () => {
    expect(failureEndsAttempt(422)).toBe(true)
    expect(failureEndsAttempt(404)).toBe(true)
    expect(failureEndsAttempt(400)).toBe(true)
    expect(failureEndsAttempt(0)).toBe(false)
    expect(failureEndsAttempt(500)).toBe(false)
    expect(failureEndsAttempt(503)).toBe(false)
  })
})

describe('checkout error messages', () => {
  it('maps the documented codes to friendly sentences', () => {
    expect(checkoutErrorMessage('OUT_OF_STOCK', 'raw')).toMatch(/just sold out.*updated your bag/)
    expect(checkoutErrorMessage('INSUFFICIENT_STOCK', 'Only 1 left in stock.')).toMatch(/^Only 1 left in stock\. We have updated your bag/)
    expect(checkoutErrorMessage('COUPON_EXPIRED', 'This coupon has expired')).toBe('This coupon has expired. Review it in your bag.')
    expect(checkoutErrorMessage('COD_LIMIT_EXCEEDED', 'Cash on delivery is available up to Rs 10,000.')).toBe('Cash on delivery is available up to Rs 10,000.')
    expect(checkoutErrorMessage('COD_DISABLED', undefined)).toMatch(/not available/)
    expect(checkoutErrorMessage('ONLINE_PAYMENTS_DISABLED', undefined)).toMatch(/choose another/)
    expect(checkoutErrorMessage('NETWORK_ERROR', undefined, 0)).toMatch(/will not place a second order/)
    expect(checkoutErrorMessage('SOMETHING', 'Boom', 503)).toMatch(/our side/)
    expect(checkoutErrorMessage('SOMETHING_ELSE', 'The server says no.', 422)).toBe('The server says no.')
  })

  it('knows which codes need the bag re-read', () => {
    for (const code of ['OUT_OF_STOCK', 'INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE', 'MAX_QUANTITY_EXCEEDED', 'VARIANT_NOT_FOUND', 'CART_EMPTY', 'COUPON_EXPIRED', 'COUPON_MIN_ORDER']) {
      expect(needsCartRefresh(code), code).toBe(true)
    }
    for (const code of ['COD_DISABLED', 'ADDRESS_NOT_FOUND', 'NETWORK_ERROR', 'VALIDATION_FAILED']) expect(needsCartRefresh(code), code).toBe(false)
  })
})

describe('payment choices', () => {
  const online: PaymentOption = { method: 'ONLINE', label: 'Pay online', available: true }
  const codOff: PaymentOption = { method: 'COD', label: 'Cash on Delivery', available: false, reasonCode: 'COD_DISABLED', reasonMessage: 'Cash on delivery is not offered right now.' }

  it('never offers online payment while the site config has it off', () => {
    expect(paymentChoices(quoteOf({ paymentOptions: [codOption, online] }), false).map((o) => o.method)).toEqual(['COD'])
    expect(paymentChoices(quoteOf({ paymentOptions: [codOption, online] }), true).map((o) => o.method)).toEqual(['COD', 'ONLINE'])
    expect(paymentChoices(quoteOf({ paymentOptions: [codOption, { ...online, available: false }] }), true).map((o) => o.method)).toEqual(['COD'])
    expect(paymentChoices(null, true)).toEqual([])
  })

  it('keeps COD listed (with its reason) when it is unavailable', () => {
    const choices = paymentChoices(quoteOf({ paymentOptions: [codOff] }), false)
    expect(choices).toEqual([codOff])
    expect(unavailableReason(choices)).toBe('Cash on delivery is not offered right now.')
    expect(unavailableReason([codOption])).toBeNull()
    expect(unavailableReason([])).toBeNull()
  })

  it('resolves to a usable method', () => {
    expect(resolveMethod([codOption], 'COD')).toBe('COD')
    expect(resolveMethod([codOption, { method: 'ONLINE', label: 'x', available: true }], 'ONLINE')).toBe('ONLINE')
    expect(resolveMethod([codOff, { method: 'ONLINE', label: 'x', available: true }], 'COD')).toBe('ONLINE')
    expect(resolveMethod([codOff], 'COD')).toBe('COD')
  })
})

describe('summary models', () => {
  it('copies the server figures of a quote and only names a valid coupon', () => {
    const model = fromQuote(quoteOf({ discount: 100, coupon: { code: 'WELCOME10', discountAmount: 100, valid: true } }))
    expect(model).toMatchObject({ subtotal: 1998, discount: 100, shipping: 99, codFee: 49, total: 2146, couponCode: 'WELCOME10' })
    expect(model.lines[0]).toMatchObject({ name: 'Block Print Kurti 1', quantity: 2, lineTotal: 1998 })
    expect(fromQuote(quoteOf({ coupon: { code: 'OLD', discountAmount: 0, valid: false } })).couponCode).toBeUndefined()
  })

  it('copies a placed order', () => {
    expect(fromOrder(orderOf({ couponCode: 'WELCOME10' }))).toMatchObject({ total: 2146, couponCode: 'WELCOME10' })
  })
})

describe('checkout reducer', () => {
  const start = () => reducer(undefined, { type: 'init' })

  it('walks the steps and remembers choices', () => {
    let s = start()
    expect(s.step).toBe('details')
    s = reducer(s, checkoutActions.stepChanged('payment'))
    s = reducer(s, checkoutActions.addressSelected(7))
    s = reducer(s, checkoutActions.noteChanged('x'.repeat(600)))
    expect(s).toMatchObject({ step: 'payment', addressId: 7 })
    expect(s.note).toHaveLength(500)
  })

  it('stores and clears the idempotency attempt and dismisses a failure when the checkout changes', () => {
    let s = reducer(start(), checkoutActions.attemptStored({ key: 'k', fingerprint: 'f' }))
    expect(s.attempt).toEqual({ key: 'k', fingerprint: 'f' })
    s = { ...s, failure: { status: 422, code: 'X', message: 'm' } }
    s = reducer(s, checkoutActions.addressSelected(2))
    expect(s.failure).toBeNull()
    s = reducer(s, checkoutActions.attemptCleared())
    expect(s.attempt).toBeNull()
  })

  it('reset keeps the last order only', () => {
    const order = orderOf()
    let s = reducer(start(), checkoutActions.addressSelected(3))
    s = { ...s, lastOrder: order }
    expect(reducer(s, checkoutActions.reset())).toMatchObject({ addressId: null, step: 'details', lastOrder: order })
  })
})
