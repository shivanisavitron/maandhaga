/** Envelope helpers and the route wrapper shared by every mock handler (docs/common.md: ApiResponse + error codes). */
import { delay, http, HttpResponse } from 'msw'
import type { FieldError, PageResponse } from '../types/api'
import { currentUser, getDb, saveDb, type MockUser } from './db'
import { ApiFail } from './errors'

export const API = '/api/v1'

/** Simulated network latency in ms. Tests set it to 0. */
let latencyMs = 140
export function setMockLatency(ms: number): void {
  latencyMs = ms
}

/** A handler result with an explicit HTTP status (201 for creates, 200 for an idempotent replay). */
export class Reply<T> {
  data: T
  status: number

  constructor(data: T, status = 200) {
    this.data = data
    this.status = status
  }
}

export const created = <T>(data: T) => new Reply(data, 201)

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

export interface Ctx {
  request: Request
  params: Record<string, string>
  query: URLSearchParams
  /** The signed-in user (always set on routes registered with `auth: true`, otherwise null for guests). */
  user: MockUser
  body<T = Record<string, unknown>>(): Promise<T>
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type Handler = (ctx: Ctx) => unknown

function bearerUser(request: Request): MockUser | null {
  const header = request.headers.get('Authorization') ?? ''
  const match = /^Bearer\s+mock-access\.(\d+)\./.exec(header)
  return match ? currentUser(Number(match[1])) : null
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiFail(400, 'BAD_REQUEST', 'Malformed JSON request body')
  }
}

/**
 * Registers `<method> /api/v1<path>`. `auth: true` answers 401 UNAUTHORIZED without a valid mock bearer token (guests
 * keep their cart in localStorage, so cart and wishlist need a session exactly as in docs/api/cart.md). Every successful
 * non-GET call persists the mock database.
 */
export function route(method: Method, path: string, handler: Handler, opts: { auth?: boolean } = {}) {
  return http[method](`${API}${path}`, async ({ request, params }) => {
    if (latencyMs > 0) await delay(latencyMs)
    try {
      const user = bearerUser(request)
      if (opts.auth && !user) throw new ApiFail(401, 'UNAUTHORIZED', 'Full authentication is required to access this resource.')
      const ctx: Ctx = {
        request,
        params: params as Record<string, string>,
        query: new URL(request.url).searchParams,
        user: user as MockUser,
        body: async <T>() => (await readBody(request)) as T,
      }
      getDb()
      const result = await handler(ctx)
      if (method !== 'get') saveDb()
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
