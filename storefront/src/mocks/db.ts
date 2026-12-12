/**
 * The stateful "server" of the mock API: users, the refresh-session stand-in, stock, carts, wishlists, addresses, orders,
 * returns, reviews, coupon usage and so on. It lives in memory and is persisted to localStorage after every write, so the
 * demo survives a page reload exactly like a real backend would. "Reset demo data" in the demo bar wipes it.
 * The static catalogue is NOT stored here (see catalogData.ts), only the stock levels.
 */
import type { Role } from '../types/api'
import type { Address, OrderItem } from '../types/checkout'
import type { OrderDetail, TrackingEntry } from '../features/orders/types'
import type { ReturnRequest } from '../features/returns/types'
import { variantsInitialStock } from './catalogData'
import { seedDb } from './seed'

export interface MockUser {
  id: number
  name: string
  email: string
  phone?: string
  /** Plain text: this is a throw-away demo database in the visitor's own browser, never a real credential store. */
  password: string
  roles: Role[]
  emailVerified: boolean
  createdAt: string
}

export type StoredAddress = Address & { userId: number }

export interface StoredCart {
  id: number
  items: { id: number; variantId: number; quantity: number }[]
  couponCode?: string
}

export interface StoredOrder extends OrderDetail {
  userId: number
  history: TrackingEntry[]
  items: OrderItem[]
}

export type StoredReturn = ReturnRequest & { userId: number }

export interface StoredReview {
  id: number
  productId: number
  userId: number
  rating: number
  title?: string
  body?: string
  reviewerName: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  createdAt: string
}

export type IdKind = 'user' | 'address' | 'cartItem' | 'order' | 'orderItem' | 'shipment' | 'ret' | 'review' | 'refund'

export interface DbState {
  version: 1
  ids: Record<IdKind, number>
  users: MockUser[]
  /** Stand-in for the HttpOnly refresh cookie: set by login/register/refresh, cleared by logout. */
  session: { userId: number } | null
  stock: Record<number, number>
  addresses: StoredAddress[]
  carts: Record<number, StoredCart>
  /** product ids, newest added first */
  wishlists: Record<number, number[]>
  orders: StoredOrder[]
  returns: StoredReturn[]
  reviews: StoredReview[]
  /** coupon code -> the user id of every order that used it */
  couponUsage: Record<string, number[]>
  newsletter: string[]
  /** `<userId>:<Idempotency-Key>` -> order number */
  idempotency: Record<string, string>
  /** password reset token -> user id */
  resetTokens: Record<string, number>
}

export const DB_KEY = 'maandhaga.mock.db.v1'

let db: DbState | null = null

function load(): DbState | null {
  try {
    const raw = window.localStorage.getItem(DB_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DbState
    return parsed && parsed.version === 1 && Array.isArray(parsed.users) && parsed.ids ? parsed : null
  } catch {
    return null
  }
}

/** Variants added to the catalogue after the state was saved start with their initial stock. */
function completeStock(state: DbState): void {
  const initial = variantsInitialStock()
  for (const [id, qty] of Object.entries(initial)) if (!(id in state.stock)) state.stock[Number(id)] = qty
}

export function getDb(): DbState {
  if (!db) {
    db = load() ?? seedDb()
    completeStock(db)
  }
  return db
}

export function saveDb(): void {
  if (!db) return
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    // Storage blocked or full: the demo keeps working from memory, it just will not survive a reload.
  }
}

/** Wipes every change and starts again from the seed. */
export function resetDb(): DbState {
  db = seedDb()
  completeStock(db)
  saveDb()
  return db
}

export function currentUser(id: number): MockUser | null {
  return getDb().users.find((u) => u.id === id) ?? null
}
