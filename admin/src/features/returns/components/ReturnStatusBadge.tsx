import { StatusBadge } from '../../../components/common/StatusBadge'
import { returnStatusTone } from '../logic'
import type { ReturnStatus } from '../types'

export function ReturnStatusBadge({ status, className }: { status: ReturnStatus; className?: string }) {
  return <StatusBadge status={status} tone={returnStatusTone(status)} className={className} />
}
