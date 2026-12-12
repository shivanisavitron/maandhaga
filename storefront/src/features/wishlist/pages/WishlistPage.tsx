import { useEffect } from 'react'
import { wishlistApi } from '../../../api/wishlist'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { EmptyState, ErrorBanner } from '../../../components/common/feedback'
import { ProductCard } from '../../../components/common/ProductCard'
import { ProductGridSkeleton } from '../../../components/common/ProductGrid'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { MoveToBag } from '../components/MoveToBag'
import { wishlistActions } from '../slice'

export default function WishlistPage() {
  const dispatch = useAppDispatch()
  const authStatus = useAppSelector((s) => s.auth.status)
  const authenticated = authStatus === 'authenticated'
  const items = useAppSelector((s) => s.wishlist.items)
  const loaded = useAppSelector((s) => s.wishlist.loaded)

  const { data, error, reload } = useAsync(
    (signal) => (authenticated ? wishlistApi.get(signal) : Promise.resolve(null)),
    [authenticated],
  )
  useEffect(() => {
    if (data) dispatch(wishlistActions.wishlistReceived(data))
  }, [data, dispatch])

  let body
  if (authStatus === 'unknown') {
    body = <ProductGridSkeleton count={4} />
  } else if (!authenticated) {
    body = (
      <EmptyState
        title="Sign in to see your wishlist"
        message="Save the pieces you love and find them again on any device."
        action={{ label: 'Sign in', to: '/login?next=%2Fwishlist' }}
      />
    )
  } else if (error && !loaded) {
    body = <ErrorBanner message={error.message} onRetry={reload} />
  } else if (!loaded) {
    body = <ProductGridSkeleton count={4} />
  } else if (items.length === 0) {
    body = <EmptyState title="Your wishlist is empty" message="Tap the heart on any piece to save it here." action={{ label: 'Explore collection', to: '/shop' }} />
  } else {
    body = (
      <ul className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
        {items.map((p) => (
          <li key={p.id}>
            <ProductCard product={p} />
            <MoveToBag product={p} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="container-page py-10 lg:py-14">
      <Seo title="Your wishlist" path="/wishlist" noindex />
      <h1 className="mb-8 font-serif text-4xl text-charcoal lg:text-5xl">Your wishlist</h1>
      {body}
    </div>
  )
}
