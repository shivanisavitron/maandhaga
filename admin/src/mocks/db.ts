/**
 * The in-browser "database" of the mock API. Plain JSON, kept in module memory and mirrored to localStorage after every
 * write so the demo survives a reload. Seeded on first use (seed.ts); `resetDb()` wipes it and the mock session.
 */
import type { Role } from '../types/api'
import type { AdminProduct, Category, InventoryMovement, MediaAsset, ProductColor, ProductSize } from '../types/catalog'
import type { Banner } from '../features/banners/api'
import type { Collection } from '../features/collections/api'
import type { CmsPage } from '../features/pages/api'
import type { AdminCoupon } from '../features/coupons/types'
import type { CustomerAddress } from '../features/customers/types'
import type { Subscriber } from '../features/newsletter/api'
import type { MenuItem } from '../features/menus/api'
import type { Order, OrderHistoryEntry, Shipment, AdminOrder } from '../features/orders/types'
import type { RefundStatus } from '../features/refunds/types'
import type { ReturnStatus, ReturnType } from '../features/returns/types'
import type { ReviewStatus } from '../features/reviews/types'
import type { Section } from '../features/sections/api'
import type { SettingValue } from '../features/settings/types'
import type { Testimonial } from '../features/testimonials/api'
import { DB_VERSION } from './ids'
import { seedDb } from './seed'

const DB_KEY = 'maandhaga.admin.mock.db.v1'
const SESSION_KEY = 'maandhaga.admin.mock.session'
const DAY_MS = 86_400_000

export interface UserRecord {
  id: number
  name: string
  email: string
  phone?: string
  /** Plain text on purpose: this is demo data that never leaves the browser. */
  password: string
  role: Role
  status: 'ACTIVE' | 'BLOCKED'
  emailVerified: boolean
  lastLoginAt?: string
  createdAt: string
  addresses: CustomerAddress[]
}

export interface OrderRecord {
  id: number
  customerId: number
  order: Order
  payment: NonNullable<AdminOrder['payment']>
  history: OrderHistoryEntry[]
  /** Newest first, as the API returns them. */
  shipments: Shipment[]
}

export interface ReturnRecord {
  id: number
  orderId: number
  orderItemId: number
  quantity: number
  type: ReturnType
  reason: string
  comments?: string
  status: ReturnStatus
  adminNote?: string
  restockedQuantity?: number
  createdAt: string
  updatedAt: string
}

export interface RefundRecord {
  id: number
  orderId: number
  returnId?: number
  amount: number
  status: RefundStatus
  providerRefundId?: string
  reason?: string
  processedAt?: string
  actorUserId?: number
  createdAt: string
  updatedAt: string
}

export type CouponRecord = Omit<AdminCoupon, 'status'>

export interface ReviewRecord {
  id: number
  productId: number
  reviewerId: number
  rating: number
  title?: string
  body?: string
  status: ReviewStatus
  verifiedPurchase: boolean
  createdAt: string
  updatedAt: string
}

export type CollectionRecord = Omit<Collection, 'productCount'> & { productIds: number[] }

export interface Db {
  version: number
  /** Start of the UTC day the data was generated for; seeded dates are shifted forward by whole days when it is stale. */
  anchor: number
  seq: Record<string, number>
  users: UserRecord[]
  categories: Omit<Category, 'productCount' | 'children'>[]
  sizes: ProductSize[]
  colors: ProductColor[]
  products: AdminProduct[]
  movements: InventoryMovement[]
  media: MediaAsset[]
  orders: OrderRecord[]
  returns: ReturnRecord[]
  refunds: RefundRecord[]
  coupons: CouponRecord[]
  reviews: ReviewRecord[]
  subscribers: Subscriber[]
  settings: Record<string, SettingValue>
  banners: Omit<Banner, 'live'>[]
  sections: Section[]
  collections: CollectionRecord[]
  testimonials: Testimonial[]
  pages: CmsPage[]
  menus: MenuItem[]
}

let cache: Db | null = null

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

/** Shifts every ISO instant in the data by `days` whole days (so "today's" orders stay recent when the demo is reopened). */
function shiftDates(value: unknown, days: number): unknown {
  if (typeof value === 'string') return ISO_INSTANT.test(value) ? new Date(Date.parse(value) + days * DAY_MS).toISOString() : value
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = shiftDates(v, days)
    return out
  }
  return value
}

function readStored(): Db | null {
  try {
    const raw = window.localStorage.getItem(DB_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Db
    if (parsed.version !== DB_VERSION) return null
    const todayStart = Math.floor(Date.now() / DAY_MS) * DAY_MS
    const days = Math.floor((todayStart - parsed.anchor) / DAY_MS)
    if (days <= 0) return parsed
    const shifted = shiftDates(parsed, days) as Db
    shifted.anchor = parsed.anchor + days * DAY_MS
    return shifted
  } catch {
    return null
  }
}

export function getDb(): Db {
  if (!cache) {
    cache = readStored() ?? seedDb(Date.now())
    saveDb()
  }
  return cache
}

export function saveDb(): void {
  if (!cache) return
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(cache))
  } catch {
    // Private mode or a full quota: the demo keeps working from memory for this page load.
  }
}

/** Drops the stored data and the mock session; the next `getDb()` seeds a fresh demo. */
export function resetDb(): void {
  cache = null
  try {
    window.localStorage.removeItem(DB_KEY)
    window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // Nothing stored, nothing to reset.
  }
}

export function currentUser(id: number): UserRecord | null {
  return getDb().users.find((u) => u.id === id) ?? null
}

/** The mock "refresh cookie": the id of the signed-in user, kept in localStorage so a reload restores the session. */
export function readSession(): number | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    const id = raw ? Number(raw) : NaN
    return Number.isInteger(id) ? id : null
  } catch {
    return null
  }
}

export function writeSession(userId: number | null): void {
  try {
    if (userId === null) window.localStorage.removeItem(SESSION_KEY)
    else window.localStorage.setItem(SESSION_KEY, String(userId))
  } catch {
    // Without storage the session lasts until the page is reloaded.
  }
}
