import { Card, ErrorBanner, Skeleton } from '../../../components/common/ui'
import { cmsErrorMessage } from './cmsError'

export function LoadError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return <ErrorBanner message={cmsErrorMessage(error)} onRetry={onRetry} />
}

/** Placeholder rows while a list loads. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="divide-y divide-nude/30">
      <div aria-busy="true" role="status" aria-label="Loading">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <Skeleton className="size-14 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
