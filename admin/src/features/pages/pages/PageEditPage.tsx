import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../../../app/hooks'
import { CheckboxField, TextAreaField, TextField } from '../../../components/common/fields'
import { Button, ButtonLink, Card, ErrorBanner, Notice, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { formatDateTime } from '../../../utils/format'
import { LoadError } from '../../settings/shared/LoadState'
import { splitServerErrors } from '../../settings/shared/serverErrors'
import { useApiQuery } from '../../settings/shared/useApiQuery'
import { emptyPageForm, formFrom, isSeeded, pagesApi, toRequest, validatePage, type CmsPage, type PageErrors, type PageForm } from '../api'
import { HtmlEditor } from '../components/HtmlEditor'

const FIELDS = ['slug', 'title', 'bodyHtml', 'seoTitle', 'seoDescription'] as const

function Editor({ page, onSaved }: { page: CmsPage | null; onSaved: (p: CmsPage) => void }) {
  const toast = useToast()
  const [form, setForm] = useState<PageForm>(() => (page ? formFrom(page) : emptyPageForm))
  const [errors, setErrors] = useState<PageErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [cleaned, setCleaned] = useState(false)
  const [saving, setSaving] = useState(false)
  const seeded = page ? isSeeded(page.slug) : false

  function set<K extends keyof PageForm>(key: K, value: PageForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault()
    const found = validatePage(form)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setSaving(true)
    setFormError(null)
    setCleaned(false)
    try {
      const request = toRequest(form)
      const saved = page ? await pagesApi.update(page.id, request) : await pagesApi.create(request)
      // The editor shows what the server stored (it sanitises on every write).
      setForm(formFrom(saved))
      setCleaned((saved.bodyHtml ?? '').trim() !== (request.bodyHtml ?? '').trim())
      toast.success(page ? 'Page saved. The storefront shows it now.' : 'Page created.')
      onSaved(saved)
    } catch (e) {
      const split = splitServerErrors(e, FIELDS, { SLUG_TAKEN: 'slug' })
      setErrors((prev) => ({ ...prev, ...split.fields }))
      setFormError(split.banner)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="space-y-6">
      {formError ? <ErrorBanner message={formError} /> : null}
      {cleaned ? <Notice tone="warning">The server removed some markup it does not allow. The editor now shows the stored version.</Notice> : null}
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Title" required value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} error={errors.title} />
          <TextField
            label="Slug"
            required
            value={form.slug}
            maxLength={120}
            readOnly={seeded}
            onChange={(e) => set('slug', e.target.value)}
            error={errors.slug}
            hint={seeded ? 'Fixed: the storefront links to this address.' : 'The page address, for example about-us. Lower-case letters, digits and hyphens.'}
          />
        </div>
        <CheckboxField label="Published" hint="Drafts are not visible on the storefront." checked={form.published} onChange={(e) => set('published', e.target.checked)} />
      </Card>
      <Card className="p-5 sm:p-6">
        <HtmlEditor value={form.bodyHtml} onChange={(v) => set('bodyHtml', v)} error={errors.bodyHtml} />
      </Card>
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-charcoal">Search engines</h2>
        <TextField label="SEO title" value={form.seoTitle} maxLength={200} onChange={(e) => set('seoTitle', e.target.value)} error={errors.seoTitle} hint="Blank uses the page title." />
        <TextAreaField label="SEO description" rows={3} value={form.seoDescription} maxLength={400} onChange={(e) => set('seoDescription', e.target.value)} error={errors.seoDescription} hint={`${form.seoDescription.trim().length} / 400`} />
      </Card>
      <div className="flex justify-end gap-2">
        <ButtonLink to="/pages" variant="secondary">
          Back to pages
        </ButtonLink>
        <Button type="submit" loading={saving}>
          {page ? 'Save page' : 'Create page'}
        </Button>
      </div>
    </form>
  )
}

export default function PageEditPage() {
  const { id } = useParams()
  const isNew = id === undefined || id === 'new'
  const pageId = Number(id)
  const navigate = useNavigate()
  const query = useApiQuery((signal) => (isNew ? Promise.resolve(null) : pagesApi.get(pageId, signal)), `cms-page-${id}`)
  useDocumentTitle(isNew ? 'New page' : query.data ? `Edit ${query.data.title}` : 'Edit page')

  const invalidId = !isNew && !Number.isInteger(pageId)

  return (
    <>
      <PageHeader
        title={isNew ? 'New page' : query.data ? query.data.title : 'Edit page'}
        description={!isNew && query.data ? `Last updated ${formatDateTime(query.data.updatedAt)}` : 'Write the page content, preview it, then save.'}
      />
      {invalidId ? <ErrorBanner message="That page address is not valid." /> : null}
      {!invalidId && query.error ? <LoadError error={query.error} onRetry={query.reload} /> : null}
      {!invalidId && query.loading && !query.data && !isNew ? (
        <div role="status" aria-label="Loading page" className="space-y-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-72" />
        </div>
      ) : null}
      {!invalidId && (isNew || query.data) && !query.error ? (
        <Editor
          key={isNew ? 'new' : query.data?.id}
          page={isNew ? null : (query.data ?? null)}
          onSaved={(saved) => {
            if (isNew) navigate(`/pages/${saved.id}`, { replace: true })
            else query.setData(saved)
          }}
        />
      ) : null}
    </>
  )
}
