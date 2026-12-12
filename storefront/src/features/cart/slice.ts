import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { AuthState } from '../auth/slice'
import type { Cart } from '../../types/cart'
import { guestItemCount, loadGuestCart, saveGuestCart, type GuestLine } from './guestCart'

export interface CartState {
  /** Server cart of the signed-in user (null for guests or before the first load). */
  cart: Cart | null
  /** Guest lines mirrored from localStorage (see guestCart.ts). */
  guest: GuestLine[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  /** Plain-language notes about the last guest-cart merge (skipped / reduced lines); shown until dismissed. */
  notices: string[]
  /** Variant of the last "Add to bag" (the drawer confirms it); cleared when the drawer closes. */
  lastAddedVariantId: number | null
}

const slice = createSlice({
  name: 'cart',
  initialState: (): CartState => ({ cart: null, guest: loadGuestCart(), status: 'idle', error: null, notices: [], lastAddedVariantId: null }),
  reducers: {
    cartLoading(state) {
      state.status = 'loading'
      state.error = null
    },
    /** Every cart endpoint answers with the whole cart: store it. */
    cartReceived(state, action: PayloadAction<Cart>) {
      state.cart = action.payload
      state.status = 'ready'
      state.error = null
    },
    cartFailed(state, action: PayloadAction<string>) {
      state.status = 'error'
      state.error = action.payload
    },
    /** Sign-out: forget the server cart. The guest cart in localStorage is untouched. */
    cartCleared(state) {
      state.cart = null
      state.status = 'idle'
      state.error = null
      state.notices = []
    },
    guestReplaced(state, action: PayloadAction<GuestLine[]>) {
      state.guest = action.payload
      saveGuestCart(action.payload)
    },
    noticesSet(state, action: PayloadAction<string[]>) {
      state.notices = action.payload
    },
    noticesDismissed(state) {
      state.notices = []
    },
    itemAdded(state, action: PayloadAction<number>) {
      state.lastAddedVariantId = action.payload
    },
    addedDismissed(state) {
      state.lastAddedVariantId = null
    },
  },
})

export const cartActions = slice.actions
export default slice.reducer

type WithCart = { auth: AuthState; cart: CartState }

/** Bag badge count: server cart for signed-in users, guest lines otherwise. Stable contract for the Navbar. */
export const selectCartItemCount = (s: WithCart): number =>
  s.auth.status === 'authenticated' ? (s.cart.cart?.itemCount ?? 0) : guestItemCount(s.cart.guest)
export const selectServerCart = (s: { cart: CartState }) => s.cart.cart
export const selectGuestLines = (s: { cart: CartState }) => s.cart.guest
