import { useState } from 'react'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { SelectField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { formatDateTime } from '../../../utils/format'
import { newsletterApi, saveBlob, type Subscriber, type SubscriberStatus } from '../api'

export default function NewsletterPage() {
  useDocumentTitle('Newsletter')
  const toast = useToast()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<SubscriberStatus | ''>('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [exporting, setExporting] = useState(false)

  const query = useQuery((signal) => newsletterApi.list({ q, status, page, size }, signal), JSON.stringify({ q, status, page, size }))
  const data = query.data

  async function exportCsv() {
    setExporting(true)
    try {
      const file = await newsletterApi.exportCsv({ q, status })
      saveBlob(file)
      toast.success(`Downloaded ${file.filename}.`)
    } catch (e) {
      toast.error(errorMessage(e, 'Could not export the subscribers.'))
    } finally {
      setExporting(false)
    }
  }

  const columns: Column<Subscriber>[] = [
    { key: 'email', header: 'E-mail', cell: (s) => <span className="font-medium text-charcoal">{s.email}</span> },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
    { key: 'subscribed', header: 'Subscribed', cell: (s) => <span className="text-muted">{formatDateTime(s.subscribedAt)}</span> },
    { key: 'unsubscribed', header: 'Unsubscribed', cell: (s) => <span className="text-muted">{formatDateTime(s.unsubscribedAt)}</span>, hideOnMobile: true },
  ]

  return (
    <>
      <PageHeader title="Newsletter" description="People who signed up for news from the shop. The export follows the status and search you have chosen; pick Subscribed for a mailing list." />
      <AdminDataTable<Subscriber>
        caption="Newsletter subscribers"
        columns={columns}
        rows={data?.items}
        getRowId={(s) => s.id}
        loading={query.loading}
        error={query.error}
        onRetry={query.reload}
        search={{
          value: q,
          onChange: (v) => {
            setQ(v)
            setPage(0)
          },
          placeholder: 'Search e-mail',
          label: 'Search subscribers',
        }}
        filters={
          <SelectField
            label="Status"
            value={status}
            className="w-44"
            onChange={(e) => {
              setStatus(e.target.value as SubscriberStatus | '')
              setPage(0)
            }}
          >
            <option value="">All subscribers</option>
            <option value="SUBSCRIBED">Subscribed</option>
            <option value="UNSUBSCRIBED">Unsubscribed</option>
          </SelectField>
        }
        toolbarActions={
          <Button variant="secondary" icon="arrowDown" loading={exporting} onClick={exportCsv}>
            Export CSV
          </Button>
        }
        filtersActive={Boolean(q || status)}
        pagination={
          data
            ? {
                page: data.page,
                size: data.size,
                totalItems: data.totalItems,
                totalPages: data.totalPages,
                onPageChange: setPage,
                onSizeChange: (s) => {
                  setSize(s)
                  setPage(0)
                },
              }
            : undefined
        }
        empty={{ title: 'No subscribers yet', message: 'Sign-ups from the shop footer and home page appear here.' }}
        emptyFiltered={{ title: 'No matching subscribers', message: 'Try a different search or status.' }}
      />
    </>
  )
}
