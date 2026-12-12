import { useCallback, useEffect, useRef, useState } from 'react'

export interface ApiQuery<T> {
  data: T | undefined
  error: Error | null
  loading: boolean
  reload: () => void
  setData: (next: T) => void
}

/**
 * Like `useQuery` but keeps the thrown error object (so a screen can tell a 403 from a network failure).
 * `key` must be a primitive; the fetcher re-runs whenever it changes or `reload()` is called.
 */
export function useApiQuery<T>(fetcher: (signal: AbortSignal) => Promise<T>, key: string): ApiQuery<T> {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const ref = useRef(fetcher)
  useEffect(() => {
    ref.current = fetcher
  })

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setLoading(true)
    setError(null)
    ref.current(controller.signal).then(
      (result) => {
        if (!current) return
        setData(result)
        setLoading(false)
      },
      (e: unknown) => {
        if (!current) return
        setError(e instanceof Error ? e : new Error('Something went wrong. Please try again.'))
        setLoading(false)
      },
    )
    return () => {
      current = false
      controller.abort()
    }
  }, [key, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, loading, reload, setData }
}
