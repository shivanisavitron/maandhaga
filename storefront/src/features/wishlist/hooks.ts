import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/errors'
import { wishlistApi } from '../../api/wishlist'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { selectWishlistHas, wishlistActions } from './slice'

/**
 * Heart toggle for one product. Signed in: `POST /wishlist/items` / `DELETE /wishlist/items/{productId}` (both answer
 * the whole wishlist, stored in Redux, so every heart and the Navbar count update together). Guests have no wishlist
 * (docs/PLAN.md), so they are sent to the login page and come back to the current URL afterwards.
 *
 *   const { active, pending, error, toggle } = useWishlistToggle(product.id)
 */
export function useWishlistToggle(productId: number) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  const active = useAppSelector(selectWishlistHas(productId))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = useCallback(async () => {
    if (!authenticated) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)
      return
    }
    setPending(true)
    setError(null)
    try {
      const list = active ? await wishlistApi.remove(productId) : await wishlistApi.add(productId)
      dispatch(wishlistActions.wishlistReceived(list))
    } catch (e) {
      setError(errorMessage(e, 'Could not update your wishlist.'))
    } finally {
      setPending(false)
    }
  }, [authenticated, active, productId, dispatch, navigate, location.pathname, location.search])

  return { active, pending, error, toggle }
}

/** Loads the wishlist when a session starts and drops it on sign-out; mounted once by the root layout. */
export function useWishlistBootstrap() {
  const dispatch = useAppDispatch()
  const status = useAppSelector((s) => s.auth.status)
  const userId = useAppSelector((s) => s.auth.user?.id)

  useEffect(() => {
    if (status === 'anonymous') {
      dispatch(wishlistActions.wishlistCleared())
      return
    }
    if (status !== 'authenticated') return
    let cancelled = false
    wishlistApi.get().then(
      (list) => {
        if (!cancelled) dispatch(wishlistActions.wishlistReceived(list))
      },
      () => undefined, // The hearts simply start empty; toggling still works and re-syncs from the server answer.
    )
    return () => {
      cancelled = true
    }
  }, [status, userId, dispatch])
}
