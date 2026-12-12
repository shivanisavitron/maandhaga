import { EmptyState } from '../common/feedback'
import { Seo } from '../common/Seo'

export default function NotFoundPage() {
  return (
    <div className="container-page py-16">
      <Seo title="Page not found" noindex />
      <EmptyState
        title="We could not find that page"
        message="The link may be old, or the piece you are looking for is no longer available."
        action={{ label: 'Continue shopping', to: '/shop' }}
      />
    </div>
  )
}
