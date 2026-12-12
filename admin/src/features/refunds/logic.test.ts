import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import { describeRefundError, parseRefundAmount, refundActions, refundableBalance, refundCreateRequest, refundUpdateRequest, validateRefundStatusChange } from './logic'

describe('refundActions', () => {
  it('lists only the allowed statuses, with failure last', () => {
    expect(refundActions(['FAILED', 'APPROVED']).map((a) => a.label)).toEqual(['Approve', 'Mark failed'])
    expect(refundActions(['REFUNDED', 'PROCESSING', 'FAILED']).map((a) => a.label)).toEqual(['Mark processing', 'Mark refunded', 'Mark failed'])
    expect(refundActions([])).toEqual([])
  })
})

describe('parseRefundAmount', () => {
  it('treats blank as "use the server default"', () => {
    expect(parseRefundAmount('  ', 100)).toEqual({ value: undefined })
  })
  it('accepts plain amounts with at most two decimals, with thousands separators', () => {
    expect(parseRefundAmount('499.5', 1000)).toEqual({ value: 499.5 })
    expect(parseRefundAmount('1,000', 1000)).toEqual({ value: 1000 })
  })
  it('rejects zero, text, negatives and three decimals', () => {
    expect(parseRefundAmount('0', 100).error).toMatch(/greater than zero/)
    expect(parseRefundAmount('abc', 100).error).toMatch(/Enter an amount/)
    expect(parseRefundAmount('-5', 100).error).toMatch(/Enter an amount/)
    expect(parseRefundAmount('1.234', 100).error).toMatch(/2 decimals/)
  })
  it('rejects more than the refundable balance but allows exactly the balance', () => {
    expect(parseRefundAmount('148.01', 148).error).toMatch(/refundable balance of ₹148/)
    expect(parseRefundAmount('148', 148)).toEqual({ value: 148 })
    expect(parseRefundAmount('99999', undefined)).toEqual({ value: 99999 })
  })
})

describe('refundableBalance', () => {
  it('uses the server figure of the same order, else the upper bound', () => {
    const existing = [
      { orderId: 9, refundableRemaining: 5 },
      { orderId: 301, refundableRemaining: 148 },
    ]
    expect(refundableBalance(existing, 301, 1148)).toBe(148)
    expect(refundableBalance(existing, 302, 700)).toBe(700)
    expect(refundableBalance([], 301, undefined)).toBeUndefined()
  })
})

describe('refund status changes', () => {
  const cod = { offline: true }
  const online = { offline: false }
  it('requires a note for FAILED', () => {
    expect(validateRefundStatusChange(cod, 'FAILED', { note: ' ', providerRefundId: '' }).note).toMatch(/required/)
    expect(validateRefundStatusChange(cod, 'FAILED', { note: 'Bank rejected', providerRefundId: '' })).toEqual({})
    expect(validateRefundStatusChange(cod, 'APPROVED', { note: '', providerRefundId: '' })).toEqual({})
  })
  it('never sends a provider refund id for cash on delivery or before the REFUNDED step', () => {
    const draft = { note: '', providerRefundId: 'rfnd_1' }
    expect(refundUpdateRequest(cod, 'REFUNDED', draft)).toEqual({ status: 'REFUNDED' })
    expect(refundUpdateRequest(online, 'PROCESSING', draft)).toEqual({ status: 'PROCESSING' })
    expect(refundUpdateRequest(online, 'REFUNDED', draft)).toEqual({ status: 'REFUNDED', providerRefundId: 'rfnd_1' })
  })
})

describe('refundCreateRequest', () => {
  it('sends exactly one target and only the optional fields that were filled', () => {
    expect(refundCreateRequest({ returnId: 14 }, undefined, '')).toEqual({ returnId: 14 })
    expect(refundCreateRequest({ orderId: 301 }, 250.5, ' Order cancelled ')).toEqual({ orderId: 301, amount: 250.5, reason: 'Order cancelled' })
  })
})

describe('describeRefundError', () => {
  it('maps the documented codes to fields and reloads', () => {
    expect(describeRefundError(new ApiError(422, 'REFUND_EXCEEDS_PAYMENT', 'Too much.'))).toMatchObject({ field: 'amount', stale: false })
    expect(describeRefundError(new ApiError(409, 'PROVIDER_REFUND_ID_TAKEN', 'x'))).toMatchObject({ field: 'providerRefundId' })
    expect(describeRefundError(new ApiError(400, 'REASON_REQUIRED', 'x'))).toMatchObject({ field: 'note' })
    expect(describeRefundError(new ApiError(409, 'REFUND_ALREADY_EXISTS', 'x'))).toMatchObject({ field: 'target' })
    expect(describeRefundError(new ApiError(409, 'CONCURRENT_UPDATE', 'x'))).toMatchObject({ stale: true })
    expect(describeRefundError(new ApiError(422, 'INVALID_REFUND_TRANSITION', 'No.'))).toMatchObject({ stale: true })
  })
  it('puts a server field error under its field', () => {
    const err = new ApiError(400, 'VALIDATION_FAILED', 'Validation failed', [{ field: 'amount', message: 'must be at least 0.01' }])
    expect(describeRefundError(err)).toMatchObject({ field: 'amount', message: 'The amount must be at least 0.01.' })
  })
})
