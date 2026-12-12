import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, ButtonLink, Card, EmptyState, ErrorBanner, PageHeader, Skeleton, Spinner } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import type { AdminProduct } from '../../../types/catalog'
import { categoriesApi } from '../../categories/api'
import { colorsApi, sizesApi } from '../../sizes-colors/api'
import { productsApi } from '../api'
import { ProductForm } from '../components/ProductForm'

function FormSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading product">
      {[0, 1, 2].map((i) => (
        <Card key={i} className="space-y-4 p-6">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </Card>
      ))}
    </div>
  )
}

export default function ProductEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isNew = id === undefined
  const productId = id ? Number(id) : Number.NaN
  const validId = isNew || (Number.isInteger(productId) && productId > 0)
  useDocumentTitle(isNew ? 'New product' : 'Edit product')

  const categories = useQuery((s) => categoriesApi.list(s), 'categories')
  const sizes = useQuery((s) => sizesApi.list(s), 'sizes')
  const colors = useQuery((s) => colorsApi.list(s), 'colors')
  const product = useQuery((s) => productsApi.get(productId, s), `product:${id}`, !isNew && validId)

  const [reloadFrom, setReloadFrom] = useState<AdminProduct | null>(null)
  const [confirm, setConfirm] = useState<'archive' | 'delete' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const reloading = reloadFrom !== null && product.data === reloadFrom && !product.error
  const error = categories.error ?? sizes.error ?? colors.error ?? product.error
  const ready = categories.data && sizes.data && colors.data && (isNew || product.data)

  function retryAll() {
    categories.reload()
    sizes.reload()
    colors.reload()
    if (!isNew) product.reload()
  }

  function reloadProduct() {
    setReloadFrom(product.data ?? null)
    product.reload()
  }

  async function setStatus(status: 'ARCHIVED' | 'DRAFT') {
    if (!product.data) return
    setActionError(null)
    try {
      product.setData(await productsApi.setStatus(product.data.id, status))
      toast.success(status === 'ARCHIVED' ? 'Product archived.' : 'Product restored as a draft.')
    } catch (e) {
      setActionError(errorMessage(e))
    }
  }

  async function confirmAction() {
    const current = product.data
    if (!current) return
    if (confirm === 'archive') {
      product.setData(await productsApi.setStatus(current.id, 'ARCHIVED'))
      toast.success('Product archived.')
      setConfirm(null)
      return
    }
    const result = await productsApi.remove(current.id)
    setConfirm(null)
    if (result.archived) {
      toast.success('This product has orders, so it was archived instead of deleted.')
      product.reload()
    } else {
      toast.success(`"${current.name}" deleted.`)
      navigate('/products', { replace: true })
    }
  }

  if (!validId) {
    return (
      <Card>
        <EmptyState title="Product not found" message="This product link is not valid." action={<ButtonLink to="/products">Back to products</ButtonLink>} />
      </Card>
    )
  }

  const current = product.data
  return (
    <>
      <PageHeader
        title={isNew ? 'New product' : (current?.name ?? 'Product')}
        description={isNew ? 'Create a product with its variants, stock and images.' : current ? `SKU base ${current.skuBase}` : undefined}
        actions={
          current ? (
            <>
              <StatusBadge status={current.status} />
              {current.status === 'ARCHIVED' ? (
                <Button variant="secondary" icon="restore" onClick={() => void setStatus('DRAFT')}>
                  Restore
                </Button>
              ) : (
                <Button variant="secondary" icon="archive" onClick={() => setConfirm('archive')}>
                  Archive
                </Button>
              )}
              <Button variant="danger" icon="trash" onClick={() => setConfirm('delete')}>
                Delete
              </Button>
            </>
          ) : undefined
        }
      />

      {actionError ? (
        <div className="mb-4">
          <ErrorBanner message={actionError} />
        </div>
      ) : null}

      {error && !ready ? <ErrorBanner message={error} onRetry={retryAll} /> : null}
      {!error && !ready ? <FormSkeleton /> : null}
      {error && ready ? (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={retryAll} />
        </div>
      ) : null}

      {ready && reloading ? <Spinner label="Reloading product" /> : null}
      {ready && !reloading ? (
        <ProductForm
          key={`${isNew ? 'new' : id}:${current?.status ?? ''}`}
          product={isNew ? undefined : product.data}
          categories={categories.data!}
          sizes={sizes.data!}
          colors={colors.data!}
          onProductChange={(p) => product.setData(p)}
          onReload={reloadProduct}
        />
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'delete' ? 'Delete product?' : 'Archive product?'}
        confirmLabel={confirm === 'delete' ? 'Delete product' : 'Archive product'}
        danger={confirm === 'delete'}
        onConfirm={confirmAction}
        onClose={() => setConfirm(null)}
      >
        {confirm === 'delete' ? (
          <>
            <p>
              <strong>{current?.name}</strong> will be deleted permanently.
            </p>
            <p className="text-muted">If customers have ordered it, it is archived instead so order history stays intact.</p>
          </>
        ) : (
          <p>
            <strong>{current?.name}</strong> will be hidden from the shop. You can restore it later.
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
