/**
 * Envelope helpers and the route wrapper shared by every mock handler (docs/common.md: ApiResponse + error codes).
 * Same conventions as the real API: 401 UNAUTHORIZED without a valid bearer token, 403 FORBIDDEN for the wrong role,
 * `{ success, data, error, timestamp }` on every answer, null fields omitted (handlers build DTOs with `undefined`).
 */
import { delay, http, HttpResponse } from 'msw'
import type { FieldError, PageResponse, Role } from '../types/api'
import { ApiFail } from './errors'
import { currentUser, getDb, saveDb, type Db, type UserRecord } from './db'

export const API = '/api/v1'

/** Simulated network latency in ms (tests set it to 0). */
let latencyMs = 120
export function setMockLatency(ms: number): void {
  latencyMs = ms
}

export { ApiFail, badRequest, business, conflict, invalid, notFound } from './errors'

/** A handler result with an explicit HTTP status (201 for creates). */
export class Reply<T> {
  data: T
  status: number

  constructor(data: T, status = 200) {
    this.data = data
    this.status = status
  }
}

export const created = <T>(data: T) => new Reply(data, 201)

/** A raw response (the CSV export is the one endpoint that is not wrapped in the envelope). */
export class Raw {
  response: Response

  constructor(response: Response) {
    this.response = response
  }
}

export function envelope<T>(data: T) {
  return { success: true, data, error: null, timestamp: new Date().toISOString() }
}

export function failure(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
  return HttpResponse.json({ success: false, data: null, error: { code, message, fieldErrors }, timestamp: new Date().toISOString() }, { status })
}

export function pageOf<T>(all: T[], page: number, size: number): PageResponse<T> {
  const safeSize = Math.min(Math.max(size, 1), 100)
  const safePage = Math.max(page, 0)
  const items = all.slice(safePage * safeSize, safePage * safeSize + safeSize)
  return { items, page: safePage, size: safeSize, totalItems: all.length, totalPages: Math.max(1, Math.ceil(all.length / safeSize)) }
}

export type Access = 'public' | 'user' | 'admin' | 'super'

export interface Ctx {
  request: Request
  params: Record<string, string>
  query: URLSearchParams
  db: Db
  /** The signed-in user (always set unless the route is public). */
  user: UserRecord
  body<T = Record<string, unknown>>(): Promise<T>
  form(): Promise<FormData>
  /** Integer path parameter (404-safe: NaN becomes 0, which matches nothing). */
  id(name?: string): number
  str(name: string): string
  int(name: string, fallback: number): number
  /** Pagination query `page` (0-based) and `size`, with the endpoint's default size. */
  paging(defaultSize?: number): { page: number; size: number }
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type Handler = (ctx: Ctx) => unknown

export function bearerUser(request: Request): UserRecord | null {
  const header = request.headers.get('Authorization') ?? ''
  const match = /^Bearer\s+mock-access\.(\d+)\./.exec(header)
  if (!match) return null
  const user = currentUser(Number(match[1]))
  return user && user.status === 'ACTIVE' ? user : null
}

function hasRole(user: UserRecord, required: Role): boolean {
  const rank: Record<Role, number> = { CUSTOMER: 0, ADMIN: 1, SUPER_ADMIN: 2 }
  return rank[user.role] >= rank[required]
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiFail(400, 'MALFORMED_REQUEST', 'Malformed JSON request body')
  }
}

/**
 * Registers `<method> /api/v1<path>`. `access` follows the security matrix of docs/PLAN.md section 3. Every successful
 * non-GET call persists the mock database.
 */
export function route(method: Method, path: string, access: Access, handler: Handler) {
  return http[method](`${API}${path}`, async ({ request, params }) => {
    if (latencyMs > 0) await delay(latencyMs)
    try {
      const user = bearerUser(request)
      if (access !== 'public' && !user) throw new ApiFail(401, 'UNAUTHORIZED', 'Full authentication is required to access this resource.')
      if (access === 'admin' && user && !hasRole(user, 'ADMIN')) throw new ApiFail(403, 'FORBIDDEN', 'Access denied.')
      if (access === 'super' && user && !hasRole(user, 'SUPER_ADMIN')) throw new ApiFail(403, 'FORBIDDEN', 'Access denied.')
      const query = new URL(request.url).searchParams
      const ctx: Ctx = {
        request,
        params: params as Record<string, string>,
        query,
        db: getDb(),
        user: user as UserRecord,
        body: async <T>() => (await readBody(request)) as T,
        form: () => request.formData(),
        id: (name = 'id') => {
          const n = Number((params as Record<string, string>)[name])
          return Number.isInteger(n) ? n : 0
        },
        str: (name) => (query.get(name) ?? '').trim(),
        int: (name, fallback) => {
          const raw = query.get(name)
          if (raw === null || raw.trim() === '') return fallback
          const n = Number(raw)
          if (!Number.isInteger(n)) throw new ApiFail(400, 'INVALID_PARAMETER', `Invalid value for parameter '${name}'.`)
          return n
        },
        paging: (defaultSize = 20) => {
          const page = Math.max(0, ctx.int('page', 0))
          const size = Math.min(100, Math.max(1, ctx.int('size', defaultSize)))
          return { page, size }
        },
      }
      const result = await handler(ctx)
      if (method !== 'get') saveDb()
      if (result instanceof Raw) return result.response
      if (result instanceof Reply) return HttpResponse.json(envelope(result.data), { status: result.status })
      return HttpResponse.json(envelope(result === undefined ? null : result))
    } catch (e) {
      if (e instanceof ApiFail) return failure(e.status, e.code, e.message, e.fieldErrors)
      console.error('[mock api]', e)
      return failure(500, 'INTERNAL_ERROR', 'Something went wrong in the mock API.')
    }
  })
}

/** Last handler: an endpoint the mock does not implement answers a clean 404 envelope instead of Vite's index.html. */
export const unhandledApi = http.all(`${API}/*`, ({ request }) => {
  console.warn(`[mock api] no mock for ${request.method} ${new URL(request.url).pathname}`)
  return failure(404, 'NOT_FOUND', 'This endpoint is not available in demo mode.')
})
