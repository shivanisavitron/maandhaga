import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Wishlist } from '../../types/cart'
import type { ProductCardData } from '../../types/catalog'

export interface WishlistState {
  /** Product cards of the signed-in user's wishlist, newest first (empty for guests: there is no guest wishlist). */
  items: ProductCardData[]
  loaded: boolean
}

const slice = createSlice({
  name: 'wishlist',
  initialState: { items: [], loaded: false } as WishlistState,
  reducers: {
    /** Every wishlist endpoint answers with the whole list: store it. */
    wishlistReceived(state, action: PayloadAction<Wishlist>) {
      state.items = action.payload.items
      state.loaded = true
    },
    wishlistCleared(state) {
      state.items = []
      state.loaded = false
    },
  },
})

export const wishlistActions = slice.actions
export default slice.reducer

export const selectWishlistCount = (s: { wishlist: WishlistState }) => s.wishlist.items.length
export const selectWishlistHas = (productId: number) => (s: { wishlist: WishlistState }) =>
  s.wishlist.items.some((p) => p.id === productId)
