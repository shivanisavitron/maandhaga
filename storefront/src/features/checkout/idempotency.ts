/**
 * A fresh `Idempotency-Key` (docs/api/orders.md: 1-100 chars of letters, digits, `.` `_` `:` `-`). `randomUUID` only exists
 * in secure contexts, so fall back to `getRandomValues`, and finally to `Math.random` (uniqueness, not secrecy, matters).
 */
export function newIdempotencyKey(): string {
  const c = typeof globalThis.crypto !== 'undefined' ? globalThis.crypto : undefined
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export interface Attempt {
  key: string
  /** What the attempt was made for (address, method, note): a different order needs a different key. */
  fingerprint: string
}

export function attemptFingerprint(addressId: number, paymentMethod: string, note: string): string {
  return `${addressId}|${paymentMethod}|${note.trim()}`
}

/** The key to send: the stored attempt's key when it is the same checkout (a retry), otherwise a new one. */
export function keyForAttempt(current: Attempt | null, fingerprint: string, make: () => string = newIdempotencyKey): Attempt {
  return current && current.fingerprint === fingerprint ? current : { key: make(), fingerprint }
}

/**
 * Whether the stored key must be dropped after a failed call. An answer with a 4xx status means the server refused
 * the order and rolled back, so the next submit is a new attempt. A network failure or a 5xx leaves the outcome unknown:
 * the retry reuses the key, so a first request that did succeed is replayed instead of ordering twice.
 */
export function failureEndsAttempt(status: number): boolean {
  return status >= 400 && status < 500
}
