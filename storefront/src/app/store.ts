import { combineReducers, configureStore } from '@reduxjs/toolkit'
import account from '../features/account/slice'
import auth from '../features/auth/slice'
import cart from '../features/cart/slice'
import checkout from '../features/checkout/slice'
import cmsPages from '../features/cms-pages/slice'
import home from '../features/home/slice'
import orders from '../features/orders/slice'
import product from '../features/product/slice'
import returns from '../features/returns/slice'
import reviews from '../features/reviews/slice'
import shop from '../features/shop/slice'
import wishlist from '../features/wishlist/slice'

/**
 * One reducer per feature, imported from `features/<name>/slice.ts` (default export). Later tasks only edit the slice
 * file of their own feature; this file already lists every planned feature. The key of `cms-pages` is `cmsPages`.
 */
export const rootReducer = combineReducers({
  account,
  auth,
  cart,
  checkout,
  cmsPages,
  home,
  orders,
  product,
  returns,
  reviews,
  shop,
  wishlist,
})

export function createAppStore(preloadedState?: Partial<ReturnType<typeof rootReducer>>) {
  return configureStore({ reducer: rootReducer, preloadedState })
}

export const store = createAppStore()

export type RootState = ReturnType<typeof rootReducer>
export type AppStore = ReturnType<typeof createAppStore>
export type AppDispatch = AppStore['dispatch']
