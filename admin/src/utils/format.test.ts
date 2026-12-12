import { discountPercent, formatBytes, formatMoney, parseDecimal } from './format'

describe('discountPercent', () => {
  it('rounds to two decimals', () => {
    expect(discountPercent(1499, 999)).toBe(33.36)
    expect(discountPercent(2000, 1500)).toBe(25)
  })
  it('is 0 when there is no discount or input is unusable', () => {
    expect(discountPercent(1000, 1000)).toBe(0)
    expect(discountPercent(1000, 1200)).toBe(0)
    expect(discountPercent(Number.NaN, 500)).toBe(0)
    expect(discountPercent(0, 0)).toBe(0)
  })
})

describe('parseDecimal / formatMoney / formatBytes', () => {
  it('parses typed amounts', () => {
    expect(parseDecimal('1,499.50')).toBe(1499.5)
    expect(parseDecimal('  ')).toBeNaN()
    expect(parseDecimal('abc')).toBeNaN()
  })
  it('formats INR with Indian grouping', () => {
    expect(formatMoney(1499)).toContain('1,499')
    expect(formatMoney(1234567)).toContain('12,34,567')
    expect(formatMoney(undefined)).toBe('–')
  })
  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})
