import type { DbState, IdKind } from './db'

/** Next auto-increment id of a kind (kept in the database state so ids survive a reload). */
export function nextId(state: DbState, kind: IdKind): number {
  state.ids[kind] += 1
  return state.ids[kind]
}
