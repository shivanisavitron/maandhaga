import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, ButtonLink, Button, ErrorBanner, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { CreateRefundDialog } from '../../refunds/components/CreateRefundDialog'
import { returnsApi } from '../api'
import { ReturnActions } from '../components/ReturnActions'
import { ReturnRefundsCard, ReturnItemCard, ReturnSidebar } from '../components/ReturnSections'
import { ReturnStatusBadge } from '../components/ReturnStatusBadge'
import { WorkflowSteps } from '../components/WorkflowSteps'
import { canCreateRefund, RETURN_STEPS, refundBlockedReason, returnTypeLabel } from '../logic'

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-busy="true" aria-label="Loading return request">
      <div className="space-y-6">
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </div>
  )
}

export default function ReturnDetailPage() {
  const { id } = useParams()
  const returnId = Number(id)
  const valid = Number.isInteger(returnId) && returnId > 0
  const navigate = useNavigate()
  const query = useQuery((signal) => returnsApi.get(returnId, signal), String(id), valid)
  const detail = query.data
  const [refundOpen, setRefundOpen] = useState(false)
  useDocumentTitle(detail ? `${returnTypeLabel(detail.type)} #${detail.id}` : 'Return request')

  if (!valid) {
    return (
      <>
        <PageHeader title="Request not found" description="That return request number is not valid." />
        <ButtonLink to="/returns" variant="secondary">
          Back to returns
        </ButtonLink>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={detail ? `${returnTypeLabel(detail.type)} request #${detail.id}` : 'Return request'}
        description={detail ? `Order ${detail.orderNumber} · requested ${formatDateTime(detail.createdAt)}` : undefined}
        actions={
          <>
            {detail ? <ReturnStatusBadge status={detail.status} className="px-3 py-1 text-sm" /> : null}
            <Link to="/returns" className="text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
              All returns
            </Link>
          </>
        }
      />
      {query.error ? (
        <div className="mb-4">
          <ErrorBanner message={query.error} onRetry={query.reload} />
        </div>
      ) : null}
      {!detail && !query.error ? <DetailSkeleton /> : null}
      {detail ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <ReturnItemCard detail={detail} />
            <Card className="p-5">
              <h2 className="mb-4 font-serif text-2xl text-charcoal">Progress</h2>
              <WorkflowSteps label="Return progress" steps={RETURN_STEPS} current={detail.status} terminal={{ status: 'REJECTED', tone: 'danger' }} />
              {detail.status === 'REJECTED' ? <p className="mt-3 text-sm text-muted">Rejected requests free their units again, so the customer may file a new one while the return window lasts.</p> : null}
            </Card>
          </div>
          <div className="space-y-6">
            <ReturnActions detail={detail} onUpdated={query.setData} onStale={query.reload}>
              <ReturnRefundsCard detail={detail} note={refundBlockedReason(detail)}>
                {canCreateRefund(detail) ? (
                  <Button variant="secondary" onClick={() => setRefundOpen(true)}>
                    Create refund
                  </Button>
                ) : null}
              </ReturnRefundsCard>
            </ReturnActions>
            <ReturnSidebar detail={detail} />
          </div>
          <CreateRefundDialog
            open={refundOpen}
            onClose={() => setRefundOpen(false)}
            fixedReturn={detail}
            onStale={query.reload}
            onCreated={(refund) => {
              setRefundOpen(false)
              navigate(`/refunds/${refund.id}`)
            }}
          />
        </div>
      ) : null}
    </>
  )
}
