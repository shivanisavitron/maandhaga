import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../api/errors'

export interface QueryState<T> {
  data: T | undefined
  error: string | null
  loading: boolean
  reload: () => void
  /** Replace the cached data (e.g. after a mutation returned the fresh entity). */
  setData: (next: T) => void
}

/**
 * Minimal data loader: runs `fetcher` on mount and whenever `key` changes, ignores stale responses,
 * exposes loading/error and a `reload`. `key` must be a primitive (e.g. a JSON string of the params).
 */
export function useQuery<T>(fetcher: (signal: AbortSignal) => Promise<T>, key: string, enabled = true): QueryState<T> {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [tick, setTick] = useState(0)
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let current = true
    setLoading(true)
    setError(null)
    fetcherRef.current(controller.signal).then(
      (result) => {
        if (!current) return
        setData(result)
        setLoading(false)
      },
      (e) => {
        if (!current) return
        setError(errorMessage(e))
        setLoading(false)
      },
    )
    return () => {
      current = false
      controller.abort()
    }
  }, [key, tick, enabled])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, loading, reload, setData }
}
