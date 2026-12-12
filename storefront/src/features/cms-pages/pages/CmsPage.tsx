import { useParams } from 'react-router-dom'
import { siteApi } from '../../../api/site'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import NotFoundPage from '../../../components/layout/NotFoundPage'
import { useAsync } from '../../../hooks/useAsync'

/** `/pages/:slug` - published CMS page. `bodyHtml` is sanitised by the server on write (docs/api/cms.md). */
export default function CmsPage() {
  const { slug = '' } = useParams()
  const { data, error, loading, reload } = useAsync((signal) => siteApi.page(slug, signal), [slug])

  if (error?.status === 404) return <NotFoundPage />
  if (error) {
    return (
      <div className="container-page py-16">
        <ErrorBanner message={error.message} onRetry={reload} />
      </div>
    )
  }
  if (loading || !data) {
    return (
      <div className="container-page max-w-3xl py-16" role="status" aria-label="Loading page">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="mt-8 h-4 w-full" />
        <Skeleton className="mt-3 h-4 w-full" />
        <Skeleton className="mt-3 h-4 w-3/4" />
      </div>
    )
  }
  return (
    <article className="container-page max-w-3xl py-12 lg:py-20">
      <Seo title={data.seoTitle || data.title} description={data.seoDescription} path={`/pages/${data.slug}`} />
      <h1 className="font-serif text-4xl text-charcoal lg:text-5xl">{data.title}</h1>
      <div className="cms-body mt-10" dangerouslySetInnerHTML={{ __html: data.bodyHtml }} />
    </article>
  )
}
