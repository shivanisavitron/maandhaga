import { createContext, useContext } from 'react'

/**
 * Cart drawer contract (core owns the open/close state and the Navbar bag button; the commerce task owns what is
 * inside the drawer: `features/cart/CartDrawer.tsx`, a default-exported component with no props that renders
 * `<Drawer open={isOpen} onClose={close} title="Your bag">`).
 *
 *   const { open } = useCartDrawer()   // e.g. after "Add to bag"
 *
 * Outside a provider (unit tests) every method is a no-op.
 */
export interface CartDrawerApi {
  isOpen: boolean
  open: () => void
  close: () => void
  toggle: () => void
}

export const CartDrawerContext = createContext<CartDrawerApi>({
  isOpen: false,
  open: () => undefined,
  close: () => undefined,
  toggle: () => undefined,
})

export function useCartDrawer(): CartDrawerApi {
  return useContext(CartDrawerContext)
}
