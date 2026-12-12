import { blankToNull, isPositiveMoney } from './forms'

describe('forms helpers', () => {
  it('accepts positive amounts with at most 2 decimals', () => {
    expect(isPositiveMoney('1499')).toBe(true)
    expect(isPositiveMoney('1,499.50')).toBe(true)
    expect(isPositiveMoney('0')).toBe(false)
    expect(isPositiveMoney('12.345')).toBe(false)
    expect(isPositiveMoney('-5')).toBe(false)
    expect(isPositiveMoney('')).toBe(false)
  })
  it('turns blank text into null', () => {
    expect(blankToNull('  ')).toBeNull()
    expect(blankToNull(undefined)).toBeNull()
    expect(blankToNull(' x ')).toBe('x')
  })
})
