import { useCallback, useEffect, useState } from 'react'
import { cartApi } from '../../api/cart'
import { errorMessage } from '../../api/errors'
import { useCartDrawer } from '../../components/layout/cartDrawer'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import type { Cart } from '../../types/cart'
import { describeMerge, type CartLineModel } from './cartLogic'
import { addToGuestLines, clearGuestCart, loadGuestCart, removeGuestLine, setGuestQuantity, toMergeItems, type GuestLine } from './guestCart'
import { cartActions } from './slice'

export interface AddToCartInput {
  variantId: number
  quantity: number
  /** Display cap for guests (the server enforces stock and `checkout.maxQtyPerItem` for signed-in users). */
  maxQuantity?: number
  /** Display data stored with a guest line so the drawer can show it. Never used for pricing. */
  snapshot?: Omit<GuestLine, 'variantId' | 'quantity'>
}

export type AddToCartResult = { ok: true } | { ok: false; message: string; code?: string }

/**
 * "Add to bag" for any visitor. Signed in: `POST /cart/items` (the server validates stock and limits and answers the
 * whole cart, which is stored in Redux). Guest: the line goes to localStorage (guestCart.ts) and is merged by
 * `useCartBootstrap` after login or registration. Opens the cart drawer on success.
 *
 *   const { addToCart, isAdding, error, reset } = useAddToCart()
 *   const result = await addToCart({ variantId, quantity, snapshot })
 */
export function useAddToCart() {
  const dispatch = useAppDispatch()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  const drawer = useCartDrawer()
  const [isAdding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const addToCart = useCallback(
    async (input: AddToCartInput): Promise<AddToCartResult> => {
      setAdding(true)
      setError(null)
      try {
        if (authenticated) {
          dispatch(cartActions.cartReceived(await cartApi.addItem(input.variantId, input.quantity)))
        } else {
          const next = addToGuestLines(
            loadGuestCart(),
            { variantId: input.variantId, quantity: input.quantity, maxQuantity: input.maxQuantity, ...input.snapshot },
            input.maxQuantity,
          )
          dispatch(cartActions.guestReplaced(next))
        }
        dispatch(cartActions.itemAdded(input.variantId))
        drawer.open()
        return { ok: true }
      } catch (e) {
        const message = errorMessage(e, 'Could not add this item to your bag.')
        setError(message)
        return { ok: false, message, code: (e as { code?: string }).code }
      } finally {
        setAdding(false)
      }
    },
    [authenticated, dispatch, drawer],
  )

  return { addToCart, isAdding, error, reset: useCallback(() => setError(null), []) }
}

/**
 * Keeps the cart in sync with the session; mounted once by the root layout. MERGE HOOK POINT: when a session starts
 * (login, register or the silent refresh on page load) and guest lines exist in localStorage they are sent to
 * `POST /cart/merge` (idempotent), the answer replaces the server cart and the guest cart is cleared. Without guest
 * lines the server cart is loaded with `GET /cart`. On sign-out the server cart is dropped.
 */
export function useCartBootstrap() {
  const dispatch = useAppDispatch()
  const status = useAppSelector((s) => s.auth.status)
  const userId = useAppSelector((s) => s.auth.user?.id)

  useEffect(() => {
    if (status === 'anonymous') {
      dispatch(cartActions.cartCleared())
      dispatch(cartActions.guestReplaced(loadGuestCart()))
      return
    }
    if (status !== 'authenticated') return
    let cancelled = false
    const guest = loadGuestCart()
    dispatch(cartActions.cartLoading())
    const run: Promise<{ cart: Cart; notices: string[] }> =
      guest.length > 0
        ? cartApi.merge(toMergeItems(guest)).then((r) => ({ cart: r.cart, notices: describeMerge(r, guest) }))
        : cartApi.get().then((cart) => ({ cart, notices: [] }))
    run.then(
      ({ cart, notices }) => {
        if (cancelled) return
        dispatch(cartActions.cartReceived(cart))
        if (guest.length > 0) {
          clearGuestCart()
          dispatch(cartActions.guestReplaced([]))
          if (notices.length > 0) dispatch(cartActions.noticesSet(notices))
        }
      },
      (e: unknown) => {
        if (!cancelled) dispatch(cartActions.cartFailed(errorMessage(e, 'Could not load your bag.')))
      },
    )
    return () => {
      cancelled = true
    }
  }, [status, userId, dispatch])
}

/**
 * Re-reads the server cart (fresh stock warnings and prices). Resolves the cart, or null for guests / on failure
 * (a failure only becomes the visible cart error when there is no cart to show yet).
 */
export function useRefreshCart() {
  const dispatch = useAppDispatch()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  return useCallback(async (): Promise<Cart | null> => {
    if (!authenticated) return null
    try {
      const cart = await cartApi.get()
      dispatch(cartActions.cartReceived(cart))
      return cart
    } catch (e) {
      dispatch(cartActions.cartFailed(errorMessage(e, 'Could not load your bag.')))
      return null
    }
  }, [authenticated, dispatch])
}

/**
 * Line edits for the drawer and the cart page. Signed in: PATCH/DELETE `/cart/items/{itemId}` (the server answers the
 * whole cart, stored in Redux). Guest: edits localStorage through `guestReplaced`. `pendingKey` is the line being
 * changed; `error` is the server's message (e.g. INSUFFICIENT_STOCK) and clears with the next action.
 */
export function useCartActions() {
  const dispatch = useAppDispatch()
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(
    async (line: CartLineModel, serverCall: (itemId: number) => Promise<Cart>, guestEdit: (lines: GuestLine[]) => GuestLine[]) => {
      setError(null)
      if (line.source === 'guest') {
        dispatch(cartActions.guestReplaced(guestEdit(loadGuestCart())))
        return true
      }
      if (line.itemId === undefined) return false
      setPendingKey(line.key)
      try {
        dispatch(cartActions.cartReceived(await serverCall(line.itemId)))
        return true
      } catch (e) {
        setError(errorMessage(e, 'Could not update your bag.'))
        return false
      } finally {
        setPendingKey(null)
      }
    },
    [dispatch],
  )

  const updateQuantity = useCallback(
    (line: CartLineModel, quantity: number) =>
      run(line, (id) => cartApi.updateItem(id, quantity), (lines) => setGuestQuantity(lines, line.variantId, quantity)),
    [run],
  )
  const removeLine = useCallback(
    (line: CartLineModel) => run(line, (id) => cartApi.removeItem(id), (lines) => removeGuestLine(lines, line.variantId)),
    [run],
  )

  return { updateQuantity, removeLine, pendingKey, error, clearError: useCallback(() => setError(null), []) }
}
