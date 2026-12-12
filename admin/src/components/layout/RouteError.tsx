import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { Button, ErrorBanner } from '../common/ui'

/** Shown inside the layout when a page throws while rendering or a lazy chunk fails to load. */
export function RouteError() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Something went wrong while showing this page.'
  return (
    <div className="mx-auto max-w-xl py-16">
      <ErrorBanner message={message} />
      <div className="mt-4">
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      </div>
    </div>
  )
}
