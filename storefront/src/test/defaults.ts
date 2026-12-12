import { http } from 'msw'
import type { SiteConfig } from '../types/site'
import { API, ok, siteConfig } from './fixtures'
import { server } from './server'

const emptyCart = {
  items: [],
  itemCount: 0,
  summary: { subtotal: 0, discount: 0, shipping: 0, codFee: 0, taxIncluded: 0, total: 0, freeShippingThreshold: 1999, amountToFreeShipping: 0, hasIssues: false },
}

/**
 * Registered before every test (setup.ts): the site config, and an empty cart and wishlist for signed-in users (the
 * layout loads them). A test overrides any of them with `server.use(...)`, which takes precedence.
 */
export const defaultHandlers = [
  http.get(`${API}/site/config`, () => ok(siteConfig())),
  http.get(`${API}/cart`, () => ok(emptyCart)),
  http.get(`${API}/wishlist`, () => ok({ items: [], count: 0 })),
]

/** Serve a different site config in one test. */
export function mockSiteConfig(config: SiteConfig) {
  server.use(http.get(`${API}/site/config`, () => ok(config)))
}
