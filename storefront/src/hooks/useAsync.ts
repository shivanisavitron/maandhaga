import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, toApiError } from '../api/client'

export interface AsyncState<T> {
  data: T | null
  error: ApiError | null
  loading: boolean
  /** Runs the loader again (error banner "Try again"). */
  reload: () => void
}

interface Settled<T> {
  key: string
  data: T | null
  error: ApiError | null
}

/**
 * Runs `load` on mount and whenever `deps` change (compared by value; keep them primitives). The previous request is
 * aborted and a stale answer never overwrites a newer one. The last good `data` stays visible while the next request
 * runs (no flash of skeletons on pagination); `error` only ever belongs to the current request.
 */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [nonce, setNonce] = useState(0)
  const [settled, setSettled] = useState<Settled<T>>({ key: '', data: null, error: null })
  const key = `${JSON.stringify(deps)}#${nonce}`
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    const controller = new AbortController()
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ key, data, error: null })
      },
      (e: unknown) => {
        if (!controller.signal.aborted) setSettled((prev) => ({ key, data: prev.data, error: toApiError(e) }))
      },
    )
    return () => controller.abort()
  }, [key])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const current = settled.key === key
  const error = current ? settled.error : null
  return { data: error ? null : settled.data, error, loading: !current, reload }
}
