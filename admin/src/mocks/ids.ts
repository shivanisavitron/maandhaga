/** Bump when the shape of the stored mock database changes: older stored copies are discarded and re-seeded. */
export const DB_VERSION = 1

/** Auto-increment ids per entity kind, kept in `db.seq` so they survive a reload (kept runtime-import-free on purpose). */
export function nextId(db: { seq: Record<string, number> }, key: string): number {
  const next = (db.seq[key] ?? 0) + 1
  db.seq[key] = next
  return next
}

/** Makes sure a freshly seeded table continues after its highest id. */
export function seedSeq(db: { seq: Record<string, number> }, key: string, rows: { id: number }[]): void {
  db.seq[key] = Math.max(db.seq[key] ?? 0, ...rows.map((r) => r.id), 0)
}
