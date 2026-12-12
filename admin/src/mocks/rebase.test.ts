/** A returning visitor's stored demo is shifted forward by whole days so "today's" orders stay recent. */
import { resetDb } from './db'

const DAY = 86_400_000
const KEY = 'maandhaga.admin.mock.db.v1'

it('shifts every stored instant forward when the stored demo is days old', async () => {
  resetDb()
  const first = await import('./db')
  const fresh = first.getDb()
  const newest = fresh.orders.map((o) => o.order.placedAt).sort().at(-1) as string

  // Pretend the demo was generated three days ago: move every stored instant and the anchor back.
  const aged = JSON.parse((localStorage.getItem(KEY) as string).replace(/"(\d{4}-\d{2}-\d{2}T[^"]*Z)"/g, (_m, iso: string) => `"${new Date(Date.parse(iso) - 3 * DAY).toISOString()}"`))
  aged.anchor -= 3 * DAY
  localStorage.setItem(KEY, JSON.stringify(aged))

  const { vi } = await import('vitest')
  vi.resetModules()
  const reloaded = (await import('./db')).getDb()
  expect(reloaded.orders.map((o) => o.order.placedAt).sort().at(-1)).toBe(newest)
  expect(reloaded.anchor).toBe(fresh.anchor)
  expect(reloaded.orders).toHaveLength(fresh.orders.length)
})
