import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import type { AdminReturn } from './types'
import { canCreateRefund, describeReturnError, plannedActions, refundBlockedReason, returnActionRequest, validateReturnAction } from './logic'

describe('plannedActions', () => {
  it('offers only what the server allows, in workflow order with Reject last', () => {
    expect(plannedActions(['REJECT', 'MARK_RECEIVED', 'MARK_PICKED_UP']).map((a) => a.action)).toEqual(['MARK_PICKED_UP', 'MARK_RECEIVED', 'REJECT'])
    expect(plannedActions(['CLOSE']).map((a) => a.label)).toEqual(['Close request'])
    expect(plannedActions([])).toEqual([])
    expect(plannedActions(undefined)).toEqual([])
  })
})

describe('validateReturnAction', () => {
  it('requires a note to reject and caps every note at 1000 characters', () => {
    expect(validateReturnAction('REJECT', { note: '   ', restock: false })).toMatch(/note is required/)
    expect(validateReturnAction('REJECT', { note: 'Tags were removed', restock: false })).toBeUndefined()
    expect(validateReturnAction('APPROVE', { note: '', restock: false })).toBeUndefined()
    expect(validateReturnAction('APPROVE', { note: 'x'.repeat(1001), restock: false })).toMatch(/at most 1000/)
  })
})

describe('returnActionRequest', () => {
  it('sends restock only for MARK_RECEIVED and a trimmed note only when there is one', () => {
    expect(returnActionRequest('MARK_RECEIVED', { note: ' fine ', restock: true })).toEqual({ action: 'MARK_RECEIVED', note: 'fine', restock: true })
    expect(returnActionRequest('MARK_RECEIVED', { note: '', restock: false })).toEqual({ action: 'MARK_RECEIVED', restock: false })
    expect(returnActionRequest('APPROVE', { note: '', restock: true })).toEqual({ action: 'APPROVE' })
  })
})

describe('refund eligibility', () => {
  const base: Pick<AdminReturn, 'type' | 'status' | 'refunds'> = { type: 'RETURN', status: 'RECEIVED', refunds: [] }
  it('allows a refund for a received or closed return without a live refund', () => {
    expect(canCreateRefund(base)).toBe(true)
    expect(canCreateRefund({ ...base, status: 'CLOSED' })).toBe(true)
    expect(canCreateRefund({ ...base, refunds: [{ id: 1, amount: 10, status: 'FAILED' }] })).toBe(true)
  })
  it('blocks exchanges, unreceived returns and returns that already have a refund', () => {
    expect(canCreateRefund({ ...base, type: 'EXCHANGE' })).toBe(false)
    expect(canCreateRefund({ ...base, status: 'APPROVED' })).toBe(false)
    expect(canCreateRefund({ ...base, refunds: [{ id: 1, amount: 10, status: 'REQUESTED' }] })).toBe(false)
    expect(refundBlockedReason({ ...base, type: 'EXCHANGE' })).toMatch(/not refunded/)
    expect(refundBlockedReason({ ...base, status: 'APPROVED' })).toMatch(/once the goods have been received/)
    expect(refundBlockedReason(base)).toBeNull()
  })
})

describe('describeReturnError', () => {
  it('reloads after a concurrent update or an illegal transition', () => {
    expect(describeReturnError(new ApiError(409, 'CONCURRENT_UPDATE', 'x'))).toMatchObject({ stale: true })
    expect(describeReturnError(new ApiError(422, 'INVALID_RETURN_TRANSITION', 'Cannot approve.'))).toMatchObject({ stale: true, message: expect.stringContaining('Cannot approve.') })
  })
  it('maps REASON_REQUIRED to the note field and leaves other errors alone', () => {
    expect(describeReturnError(new ApiError(400, 'REASON_REQUIRED', 'x'))).toMatchObject({ noteField: true, stale: false })
    expect(describeReturnError(new ApiError(500, 'INTERNAL_ERROR', 'Boom'))).toEqual({ message: 'Boom', stale: false, noteField: false })
  })
})
