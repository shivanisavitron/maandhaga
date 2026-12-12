import type { Address } from '../../types/checkout'

/** One-line postal form of an address, without the recipient name and phone. */
export function formatAddressLines(a: Pick<Address, 'line1' | 'line2' | 'landmark' | 'city' | 'state' | 'pincode'>): string {
  return [a.line1, a.line2, a.landmark, `${a.city}, ${a.state} ${a.pincode}`].filter(Boolean).join(', ')
}
