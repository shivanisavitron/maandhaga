import { ApiError } from '../../api/client'
import { dateRangeError, describeOrderError, ORDER_STATUSES, planActions, shipmentRequest, validateShipment } from './logic'
import { adminOrder } from './testFixtures'

describe('planActions', () => {
  it('offers Confirm COD instead of a CONFIRMED status option for a placed COD order', () => {
    const plan = planActions(adminOrder({ allowedNextStatuses: ['CONFIRMED', 'CANCELLED'] }))
    expect(plan).toMatchObject({ canConfirmCod: true, canCancel: true, canShip: false, statusOptions: [] })
  })

  it('keeps CONFIRMED as a plain option when it is not a COD order', () => {
    const plan = planActions(adminOrder({ order: { paymentMethod: 'ONLINE' }, allowedNextStatuses: ['CONFIRMED', 'CANCELLED'] }))
    expect(plan.canConfirmCod).toBe(false)
    expect(plan.statusOptions).toEqual(['CONFIRMED'])
  })

  it('routes SHIPPED to the shipment form and CANCELLED to the cancel dialog, never to the status select', () => {
    const plan = planActions(adminOrder({ order: { status: 'PROCESSING' }, allowedNextStatuses: ['SHIPPED', 'CANCELLED'] }))
    expect(plan).toMatchObject({ canShip: true, canCancel: true, statusOptions: [] })
  })

  it('lists only what the server allows', () => {
    const plan = planActions(adminOrder({ order: { status: 'SHIPPED' }, allowedNextStatuses: ['OUT_FOR_DELIVERY', 'DELIVERED'] }))
    expect(plan.statusOptions).toEqual(['OUT_FOR_DELIVERY', 'DELIVERED'])
    expect(plan.canCancel).toBe(false)
  })

  it('has no actions for a finished order', () => {
    expect(planActions(adminOrder({ order: { status: 'DELIVERED' }, allowedNextStatuses: [] })).any).toBe(false)
  })
})

describe('describeOrderError', () => {
  it('explains an optimistic-lock conflict and asks for a reload', () => {
    const r = describeOrderError(new ApiError(409, 'CONCURRENT_UPDATE', 'Conflict'))
    expect(r.stale).toBe(true)
    expect(r.message).toMatch(/someone else changed this order/i)
  })

  it('keeps the server message of an illegal transition and reloads', () => {
    const r = describeOrderError(new ApiError(422, 'INVALID_STATUS_TRANSITION', 'Cannot move from SHIPPED to CANCELLED.'))
    expect(r.stale).toBe(true)
    expect(r.message).toContain('Cannot move from SHIPPED to CANCELLED.')
  })

  it('does not reload for ordinary errors', () => {
    expect(describeOrderError(new ApiError(400, 'REASON_REQUIRED', 'A reason is required.'))).toEqual({ message: 'A reason is required.', stale: false })
  })
})

describe('shipment form logic', () => {
  it('requires a courier and an http(s) link', () => {
    expect(validateShipment({ courier: ' ', trackingNumber: '', trackingUrl: '' }).courier).toBeDefined()
    expect(validateShipment({ courier: 'Delhivery', trackingNumber: '', trackingUrl: 'ftp://x.example' }).trackingUrl).toBeDefined()
    expect(validateShipment({ courier: 'Delhivery', trackingNumber: '', trackingUrl: 'javascript:alert(1)' }).trackingUrl).toBeDefined()
    expect(validateShipment({ courier: 'Delhivery', trackingNumber: 'DL1', trackingUrl: 'https://track.example/DL1' })).toEqual({})
  })

  it('sends only the filled fields, trimmed', () => {
    expect(shipmentRequest({ courier: ' Delhivery ', trackingNumber: '', trackingUrl: '' })).toEqual({ courier: 'Delhivery' })
    expect(shipmentRequest({ courier: 'X', trackingNumber: ' 1 ', trackingUrl: ' https://a.example ' })).toEqual({ courier: 'X', trackingNumber: '1', trackingUrl: 'https://a.example' })
  })
})

describe('dateRangeError', () => {
  it('flags an end before the start and accepts open ranges', () => {
    expect(dateRangeError('2026-11-10', '2026-11-01')).not.toBeNull()
    expect(dateRangeError('2026-11-01', '2026-11-01')).toBeNull()
    expect(dateRangeError('2026-11-01', '')).toBeNull()
    expect(dateRangeError('', '')).toBeNull()
  })
})

it('offers every order status in the filter', () => {
  expect(ORDER_STATUSES).toHaveLength(13)
})
