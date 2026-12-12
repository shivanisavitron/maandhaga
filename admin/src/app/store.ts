import { combineReducers, configureStore, type Reducer } from '@reduxjs/toolkit'
import auth from '../features/auth/slice'
import ui from '../features/ui/slice'

/**
 * Feature slices: every `features/<name>/slice.ts` that has a default-exported reducer is mounted under the key
 * `<name>` automatically, so parallel tasks only add a file in their own folder (nothing here changes).
 * `auth` and `ui` are static so their types are exact. Read an extra slice with
 * `useAppSelector((s) => (s as RootState & { orders: OrdersState }).orders)` or a typed selector in your slice file.
 */
const featureModules = import.meta.glob<{ default: Reducer }>(['../features/*/slice.ts', '!../features/auth/slice.ts', '!../features/ui/slice.ts'], {
  eager: true,
})
const extra: Record<string, Reducer> = {}
for (const [path, mod] of Object.entries(featureModules)) {
  const key = /features\/([^/]+)\/slice\.ts$/.exec(path)?.[1]
  if (key && mod.default) extra[key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = mod.default
}

export const rootReducer = combineReducers({ ...extra, auth, ui })

export function createAppStore(preloadedState?: Partial<ReturnType<typeof rootReducer>>) {
  return configureStore({ reducer: rootReducer, preloadedState: preloadedState as never })
}

export const store = createAppStore()

export type RootState = ReturnType<typeof rootReducer>
export type AppStore = ReturnType<typeof createAppStore>
export type AppDispatch = AppStore['dispatch']
