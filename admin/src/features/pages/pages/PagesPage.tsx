import { useState } from 'react'
import { useToast } from '../../../app/hooks'
import { AdminDataTable, type Column } from '../../../components/common/AdminDataTable'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { ButtonLink, PageHeader } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { formatDateTime } from '../../../utils/format'
import { cmsErrorMessage } from '../../settings/shared/cmsError'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { isSeeded, pagesApi, type CmsPage } from '../api'

export default function PagesPage() {
  useDocumentTitle('Pages')
  const toast = useToast()
  const query = useApiQuery((signal) => pagesApi.list(signal), 'cms-pages')
  const [deleting, setDeleting] = useState<CmsPage | null>(null)

  const columns: Column<CmsPage>[] = [
    { key: 'title', header: 'Title', cell: (p) => <span className="font-medium text-charcoal">{p.title}</span> },
    { key: 'slug', header: 'Address', hideOnMobile: true, cell: (p) => <span className="text-muted">/{p.slug}</span> },
    {
      key: 'status',
      header: 'Status',
      cell: (p) => <StatusBadge status={p.published ? 'PUBLISHED' : 'DRAFT'} label={p.published ? 'Published' : 'Draft'} />,
    },
    { key: 'updated', header: 'Updated', hideOnMobile: true, cell: (p) => formatDateTime(p.updatedAt) },
  ]

  async function confirmDelete() {
    if (!deleting) return
    try {
      await pagesApi.remove(deleting.id)
    } catch (e) {
      toast.error(cmsErrorMessage(e))
      throw e
    }
    toast.success('Page deleted.')
    setDeleting(null)
    query.reload()
  }

  return (
    <>
      <PageHeader
        title="Pages"
        description="Policies and information pages. The pages that came with the store keep their address; you can edit their text."
        actions={
          <ButtonLink to="/pages/new" icon="plus">
            New page
          </ButtonLink>
        }
      />
      <AdminDataTable<CmsPage>
        caption="Pages"
        columns={columns}
        rows={query.data}
        getRowId={(p) => p.id}
        loading={query.loading}
        error={query.error ? cmsErrorMessage(query.error) : null}
        onRetry={query.reload}
        rowLabel={(p) => `page ${p.title}`}
        rowActions={(p) => [
          { label: 'Edit', href: (row) => `/pages/${row.id}` },
          { label: 'Delete', danger: true, hidden: () => isSeeded(p.slug), onClick: () => setDeleting(p) },
        ]}
        empty={{ title: 'No pages yet', message: 'Create a page such as About us.' }}
      />
      <ConfirmDialog open={deleting !== null} title="Delete page?" confirmLabel="Delete page" danger onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
        <p>
          <strong>{deleting?.title}</strong> (/{deleting?.slug}) will be removed. Links to it will show a not-found page.
        </p>
      </ConfirmDialog>
    </>
  )
}
