import { Link } from 'react-router-dom'
import { catalogApi } from '../../../api/catalog'
import { useSiteConfig } from '../../../app/siteConfigContext'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { ProductGridSkeleton } from '../../../components/common/ProductGrid'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { HeroCarousel } from '../components/HeroCarousel'
import { HomeSectionView } from '../components/HomeSections'

function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading home page">
      <Skeleton className="h-56 w-full sm:h-64 lg:h-[22rem]" />
      <div className="container-page py-16">
        <Skeleton className="mb-10 h-9 w-64" />
        <ProductGridSkeleton count={4} />
      </div>
    </div>
  )
}

/** Hero used only when the CMS has no live hero banner. */
function FallbackHero() {
  const { config } = useSiteConfig()
  return (
    <section className="bg-beige py-24 text-center">
      <div className="container-page max-w-2xl">
        <h1 className="font-serif text-5xl text-charcoal">{config.brand.tagline}</h1>
        {config.seo.defaultDescription ? <p className="mt-5 text-sm text-charcoal">{config.seo.defaultDescription}</p> : null}
        <Link to="/shop" className="btn btn-primary mt-8">
          Shop Now
        </Link>
      </div>
    </section>
  )
}

export default function HomePage() {
  const { data, error, loading, reload } = useAsync((signal) => catalogApi.home(signal), [])

  return (
    <>
      <Seo path="/" />
      {error ? (
        <div className="container-page py-16">
          <ErrorBanner message={error.message} onRetry={reload} />
        </div>
      ) : loading || !data ? (
        <HomeSkeleton />
      ) : (
        <>
          {data.heroBanners.length > 0 ? <HeroCarousel banners={data.heroBanners} /> : <FallbackHero />}
          {/* Sections are rendered strictly in the order returned by the API (invisible ones are already omitted). */}
          {data.sections.map((s) => (
            <HomeSectionView key={s.key} section={s} />
          ))}
        </>
      )}
    </>
  )
}
