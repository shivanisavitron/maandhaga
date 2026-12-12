import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { CartDrawerContext } from './cartDrawer'

export function CartDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const open = useCallback(() => setOpen(true), [])
  const close = useCallback(() => setOpen(false), [])
  const toggle = useCallback(() => setOpen((v) => !v), [])
  const value = useMemo(() => ({ isOpen, open, close, toggle }), [isOpen, open, close, toggle])
  return <CartDrawerContext.Provider value={value}>{children}</CartDrawerContext.Provider>
}
