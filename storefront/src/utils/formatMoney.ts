const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

/** `1499` -> `₹1,499.00`; whole rupees drop the paise (`₹1,499`) when `compact` is set. */
export function formatMoney(amount: number | null | undefined, options: { compact?: boolean } = {}): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0
  if (options.compact && Number.isInteger(value)) return inrWhole.format(value)
  return inr.format(value)
}

/** Percentage off for display (`33.36` -> `33% off`); null when there is no discount. */
export function formatDiscount(pct: number | null | undefined): string | null {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return null
  const rounded = Math.round(pct)
  return rounded >= 1 ? `${rounded}% off` : null
}
