import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import NotFoundPage from './NotFoundPage'

/** Router error boundary: a failed lazy chunk or a render error shows a retry, never a blank page. */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  return (
    <div className="container-page flex flex-col items-center py-24 text-center" role="alert">
      <h1 className="font-serif text-4xl text-charcoal">Something went wrong</h1>
      <p className="mt-3 max-w-md text-sm text-muted">
        This page could not be displayed. Check your connection and try again.
      </p>
      <div className="mt-8 flex gap-3">
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload page
        </button>
        <Link to="/" className="btn btn-outline">
          Go to home
        </Link>
      </div>
    </div>
  )
}
