import { Link, useParams } from 'react-router-dom'
import { ButtonLink, Card, ErrorBanner, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { WorkflowSteps } from '../../returns/components/WorkflowSteps'
import { refundsApi } from '../api'
import { RefundActions } from '../components/RefundActions'
import { RefundStatusBadge, RefundSidebar, RefundSummaryCard } from '../components/RefundSections'
import { REFUND_STEPS } from '../logic'

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-busy="true" aria-label="Loading refund">
      <div className="space-y-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  )
}

export default function RefundDetailPage() {
  const { id } = useParams()
  const refundId = Number(id)
  const valid = Number.isInteger(refundId) && refundId > 0
  const query = useQuery((signal) => refundsApi.get(refundId, signal), String(id), valid)
  const refund = query.data
  useDocumentTitle(refund ? `Refund #${refund.id}` : 'Refund')

  if (!valid) {
    return (
      <>
        <PageHeader title="Refund not found" description="That refund number is not valid." />
        <ButtonLink to="/refunds" variant="secondary">
          Back to refunds
        </ButtonLink>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={refund ? `Refund #${refund.id}` : 'Refund'}
        description={refund ? `Order ${refund.orderNumber} · opened ${formatDateTime(refund.createdAt)}` : undefined}
        actions={
          <>
            {refund ? <RefundStatusBadge status={refund.status} className="px-3 py-1 text-sm" /> : null}
            <Link to="/refunds" className="text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
              All refunds
            </Link>
          </>
        }
      />
      {query.error ? (
        <div className="mb-4">
          <ErrorBanner message={query.error} onRetry={query.reload} />
        </div>
      ) : null}
      {!refund && !query.error ? <DetailSkeleton /> : null}
      {refund ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <RefundSummaryCard refund={refund} />
            <Card className="p-5">
              <h2 className="mb-4 font-serif text-2xl text-charcoal">Progress</h2>
              <WorkflowSteps label="Refund progress" steps={REFUND_STEPS} current={refund.status} terminal={{ status: 'FAILED', tone: 'danger' }} />
            </Card>
          </div>
          <div className="space-y-6">
            <RefundActions refund={refund} onUpdated={query.setData} onStale={query.reload} />
            <RefundSidebar refund={refund} />
          </div>
        </div>
      ) : null}
    </>
  )
}
