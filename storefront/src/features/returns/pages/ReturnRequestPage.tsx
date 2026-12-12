import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../../../api/client'
import { errorMessage, fieldErrorMap } from '../../../api/errors'
import { EmptyState, ErrorBanner, Skeleton } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { Thumb } from '../../orders/components/Thumb'
import { formatDateTime, variantLabel } from '../../orders/format'
import { returnsApi } from '../api'
import { makeReturnSchema, MAX_COMMENTS, toReturnBody, type ReturnFormValues } from '../returnSchema'
import type { ReturnOptions } from '../types'

/** Server codes that mean the options the form was built from are out of date: the page re-reads them. */
const STALE_CODES = new Set(['RETURN_ALREADY_OPEN', 'RETURN_QUANTITY_EXCEEDED', 'RETURN_WINDOW_EXPIRED', 'RETURN_NOT_ALLOWED', 'ORDER_ITEM_NOT_FOUND'])

function ReturnForm({ options, onStale }: { options: ReturnOptions; onStale: () => void }) {
  const navigate = useNavigate()
  const reasonId = useId()
  const commentsId = useId()
  const qtyId = useId()
  const [banner, setBanner] = useState<string | null>(null)
  const schema = useMemo(() => makeReturnSchema(options), [options])
  const returnable = options.items.filter((i) => i.returnableQuantity > 0)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ReturnFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { orderItemId: returnable.length === 1 ? String(returnable[0].orderItemId) : '', quantity: '1', type: 'RETURN', reason: '', comments: '' },
  })

  const selectedId = useWatch({ control, name: 'orderItemId' })
  const reason = useWatch({ control, name: 'reason' })
  const comments = useWatch({ control, name: 'comments' })
  const selected = returnable.find((i) => String(i.orderItemId) === selectedId)

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      const created = await returnsApi.create(options.orderNumber, toReturnBody(values))
      navigate(`/account/returns/${created.id}`, { state: { created: true } })
    } catch (e) {
      const fields = fieldErrorMap(e)
      let mapped = false
      for (const key of ['orderItemId', 'quantity', 'type', 'reason', 'comments'] as const) {
        if (fields[key]) {
          setError(key, { message: fields[key] })
          mapped = true
        }
      }
      if (e instanceof ApiError && e.code === 'COMMENTS_REQUIRED') {
        setError('comments', { message: 'Please tell us more when the reason is "Other"' })
        mapped = true
      }
      if (!mapped) setBanner(errorMessage(e, 'We could not send your request. Please try again.'))
      if (e instanceof ApiError && STALE_CODES.has(e.code)) onStale()
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Return or exchange request" className="max-w-2xl space-y-8">
      {banner ? <ErrorBanner message={banner} /> : null}

      <fieldset aria-describedby={errors.orderItemId ? 'item-error' : undefined}>
        <legend className="field-label">Which item?</legend>
        <p className="mb-3 text-xs text-muted">One item per request. Send another request for each additional item.</p>
        <Controller
          control={control}
          name="orderItemId"
          render={({ field }) => (
            <div className="space-y-3">
              {options.items.map((item) => {
                const disabled = item.returnableQuantity < 1
                const checked = field.value === String(item.orderItemId)
                return (
                  <label
                    key={item.orderItemId}
                    className={cn(
                      'flex gap-4 border p-4 text-sm transition-colors duration-200',
                      disabled ? 'cursor-not-allowed border-nude/60 opacity-60' : 'cursor-pointer hover:border-charcoal',
                      checked ? 'border-charcoal bg-beige/50' : 'border-nude',
                    )}
                  >
                    <input
                      type="radio"
                      name="orderItemId"
                      value={String(item.orderItemId)}
                      checked={checked}
                      disabled={disabled}
                      onChange={() => {
                        field.onChange(String(item.orderItemId))
                        setValue('quantity', '1')
                      }}
                      onBlur={field.onBlur}
                      className="mt-1 h-4 w-4 shrink-0 accent-charcoal"
                    />
                    <Thumb src={item.imageUrl} className="h-20 w-16" />
                    <span className="min-w-0">
                      <span className="block font-medium text-charcoal">{item.productName}</span>
                      <span className="mt-0.5 block text-muted">{variantLabel(item)}</span>
                      <span className="mt-0.5 block text-muted">
                        {formatMoney(item.unitPrice)} &middot; ordered {item.orderedQuantity}
                      </span>
                      {disabled ? (
                        <span className="mt-1 block text-xs text-muted">
                          {item.hasOpenRequest ? 'A request for this item is already open.' : 'Nothing left to return for this item.'}
                        </span>
                      ) : null}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        />
        {errors.orderItemId ? (
          <p id="item-error" className="field-error">
            {errors.orderItemId.message}
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={qtyId} className="field-label">
            Quantity
          </label>
          <select
            id={qtyId}
            className="field-input"
            disabled={!selected}
            aria-invalid={errors.quantity ? 'true' : undefined}
            aria-describedby={errors.quantity ? `${qtyId}-error` : undefined}
            {...register('quantity')}
          >
            {Array.from({ length: selected?.returnableQuantity ?? 1 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
          {errors.quantity ? (
            <p id={`${qtyId}-error`} className="field-error">
              {errors.quantity.message}
            </p>
          ) : null}
        </div>

        <fieldset>
          <legend className="field-label">What would you like?</legend>
          <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-2 text-sm text-charcoal">
            <label className="flex items-center gap-2">
              <input type="radio" value="RETURN" className="h-4 w-4 accent-charcoal" {...register('type')} />
              Return for a refund
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="EXCHANGE" className="h-4 w-4 accent-charcoal" {...register('type')} />
              Exchange
            </label>
          </div>
        </fieldset>
      </div>

      <div>
        <label htmlFor={reasonId} className="field-label">
          Reason
        </label>
        <select
          id={reasonId}
          className="field-input"
          aria-invalid={errors.reason ? 'true' : undefined}
          aria-describedby={errors.reason ? `${reasonId}-error` : undefined}
          {...register('reason')}
        >
          <option value="">Choose a reason</option>
          {options.reasons.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
        {errors.reason ? (
          <p id={`${reasonId}-error`} className="field-error">
            {errors.reason.message}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={commentsId} className="field-label">
          {reason === 'OTHER' ? 'Comments' : 'Comments (optional)'}
        </label>
        <textarea
          id={commentsId}
          rows={4}
          className="field-input py-2"
          aria-invalid={errors.comments ? 'true' : undefined}
          aria-describedby={errors.comments ? `${commentsId}-error` : `${commentsId}-count`}
          {...register('comments')}
        />
        {errors.comments ? (
          <p id={`${commentsId}-error`} className="field-error">
            {errors.comments.message}
          </p>
        ) : (
          <p id={`${commentsId}-count`} className="mt-1.5 text-xs text-muted">
            {comments.length}/{MAX_COMMENTS}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          {isSubmitting ? 'Sending...' : 'Send request'}
        </button>
        <Link to={`/account/orders/${encodeURIComponent(options.orderNumber)}`} className="btn btn-outline">
          Back to order
        </Link>
      </div>
    </form>
  )
}

/** Return / exchange request for a delivered order, driven entirely by `GET /orders/{n}/return-options`. */
export default function ReturnRequestPage() {
  const { orderNumber = '' } = useParams()
  const { data, error, loading, reload } = useAsync((signal) => returnsApi.options(orderNumber, signal), [orderNumber])
  const orderLink = `/account/orders/${encodeURIComponent(orderNumber)}`

  let body
  if (error) {
    body =
      error.code === 'ORDER_NOT_FOUND' ? (
        <EmptyState title="We could not find that order" action={{ label: 'View my orders', to: '/account/orders' }} />
      ) : (
        <ErrorBanner message={error.message} onRetry={reload} />
      )
  } else if (loading && !data) {
    body = (
      <div role="status" aria-label="Loading return options" className="max-w-2xl space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  } else if (data && !data.eligible) {
    body = (
      <div className="max-w-2xl border border-nude p-6" role="status">
        <p className="font-medium text-charcoal">This order cannot be returned or exchanged</p>
        <p className="mt-2 text-sm text-muted">{data.reasonMessage ?? 'The return window for this order is closed.'}</p>
        <Link to={orderLink} className="btn btn-outline mt-6">
          Back to order
        </Link>
      </div>
    )
  } else if (data) {
    body = (
      <>
        <p className="mb-8 max-w-2xl text-sm text-muted">
          Returns and exchanges are accepted for {data.windowDays} days after delivery
          {data.returnableUntil ? <> (until {formatDateTime(data.returnableUntil)})</> : null}.
        </p>
        <ReturnForm options={data} onStale={reload} />
      </>
    )
  }

  return (
    <>
      <Seo title="Return or exchange" noindex />
      <Link to={orderLink} className="mb-6 inline-block text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
        &larr; Order {orderNumber}
      </Link>
      <h2 className="mb-4 font-serif text-3xl text-charcoal">Return or exchange</h2>
      {body}
    </>
  )
}
