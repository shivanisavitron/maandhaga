import { validateAdjustment } from './validation'

const row = { onHand: 10, reserved: 3 }

describe('validateAdjustment', () => {
  it('requires a delta and a reason', () => {
    const e = validateAdjustment('', '', row)
    expect(e.delta).toBeDefined()
    expect(e.reason).toBeDefined()
  })
  it('rejects zero and non-integers', () => {
    expect(validateAdjustment('0', 'x', row).delta).toMatch(/zero/)
    expect(validateAdjustment('1.5', 'x', row).delta).toMatch(/whole number/)
  })
  it('does not allow dropping below the reserved units', () => {
    expect(validateAdjustment('-8', 'x', row).delta).toMatch(/reserved/)
    expect(validateAdjustment('-7', 'x', row)).toEqual({})
  })
  it('accepts positive numbers with an explicit plus sign', () => {
    expect(validateAdjustment('+5', 'Restocked', row)).toEqual({})
  })
})
