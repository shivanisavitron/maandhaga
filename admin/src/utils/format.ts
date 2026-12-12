const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

/** Format an INR amount ("₹1,499" / "₹1,499.50"). Missing values render as an en dash. */
export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return inr.format(value)
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  return new Intl.NumberFormat('en-IN').format(value)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '–'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '–'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '–'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '–'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(d)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '–'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Discount percentage between MRP and sale price, rounded to 2 decimals; 0 when it cannot be computed. */
export function discountPercent(mrp: number, sale: number): number {
  if (!Number.isFinite(mrp) || !Number.isFinite(sale) || mrp <= 0 || sale <= 0 || sale >= mrp) return 0
  return Math.round(((mrp - sale) / mrp) * 10000) / 100
}

/** Parse a user typed decimal ("1,499.50"). Returns NaN when it is not a number. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(/,/g, '')
  if (t === '') return Number.NaN
  return Number(t)
}
