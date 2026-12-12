import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { ButtonLink } from '../common/ui'

export default function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <div className="mb-4 h-px w-12 bg-nude" aria-hidden="true" />
      <h1 className="font-serif text-3xl text-charcoal">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page you are looking for does not exist or has moved.</p>
      <ButtonLink to="/dashboard" variant="secondary" className="mt-6">
        Back to the dashboard
      </ButtonLink>
    </div>
  )
}
