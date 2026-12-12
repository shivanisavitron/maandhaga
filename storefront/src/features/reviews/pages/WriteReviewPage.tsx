import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../../../api/client'
import { errorMessage, fieldErrorMap } from '../../../api/errors'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { EmptyState, ErrorBanner, Skeleton, SuccessBanner } from '../../../components/common/feedback'
import { Seo } from '../../../components/common/Seo'
import { useAsync } from '../../../hooks/useAsync'
import { ordersApi } from '../../orders/api'
import { Thumb } from '../../orders/components/Thumb'
import { variantLabel } from '../../orders/format'
import { canReview } from '../../orders/status'
import type { OrderItem } from '../../../types/checkout'
import { reviewsApi } from '../api'
import { RatingInput } from '../components/RatingInput'
import { MAX_BODY, MAX_TITLE, reviewSchema, toReviewBody, type ReviewFormValues } from '../reviewSchema'
import { reviewsActions } from '../slice'

function ReviewForm({ item, orderNumber }: { item: OrderItem; orderNumber: string }) {
  const dispatch = useAppDispatch()
  const alreadyReviewed = useAppSelector((s) => s.reviews.reviewedProductIds.includes(item.productId))
  const [banner, setBanner] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [duplicate, setDuplicate] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ReviewFormValues>({ resolver: zodResolver(reviewSchema), defaultValues: { rating: 0, title: '', body: '' } })
  const body = useWatch({ control, name: 'body' })

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      await reviewsApi.create(item.productId, toReviewBody(values))
      dispatch(reviewsActions.productReviewed(item.productId))
      setSubmitted(true)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'REVIEW_ALREADY_EXISTS') {
        dispatch(reviewsActions.productReviewed(item.productId))
        setDuplicate(true)
        return
      }
      const fields = fieldErrorMap(e)
      let mapped = false
      for (const key of ['rating', 'title', 'body'] as const) {
        if (fields[key]) {
          setError(key, { message: fields[key] })
          mapped = true
        }
      }
      if (e instanceof ApiError && e.code === 'NOT_VERIFIED_PURCHASER') {
        setBanner('Only customers with a delivered order of this piece can review it.')
      } else if (!mapped) {
        setBanner(errorMessage(e, 'We could not send your review. Please try again.'))
      }
    }
  })

  const links = (
    <div className="mt-8 flex flex-wrap gap-3">
      <Link to={`/account/orders/${encodeURIComponent(orderNumber)}`} className="btn btn-outline">
        Back to order
      </Link>
      <Link to={`/product/${encodeURIComponent(item.productSlug)}`} className="btn btn-outline">
        View product
      </Link>
    </div>
  )

  if (submitted) {
    return (
      <div>
        <SuccessBanner>Thank you for your review. It will appear on the product page once our team has approved it.</SuccessBanner>
        {links}
      </div>
    )
  }
  if (duplicate || alreadyReviewed) {
    return (
      <div>
        <div role="status" className="border border-nude bg-beige/40 px-4 py-3 text-sm text-charcoal">
          You have already reviewed this product. Each customer can review a product once.
        </div>
        {links}
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Write a review" className="max-w-2xl space-y-6">
      {banner ? <ErrorBanner message={banner} /> : null}
      <Controller control={control} name="rating" render={({ field }) => <RatingInput value={field.value} onChange={field.onChange} error={errors.rating?.message} />} />
      <div>
        <label htmlFor="review-title" className="field-label">
          Title (optional)
        </label>
        <input
          id="review-title"
          className="field-input"
          maxLength={MAX_TITLE + 50}
          aria-invalid={errors.title ? 'true' : undefined}
          aria-describedby={errors.title ? 'review-title-error' : undefined}
          {...register('title')}
        />
        {errors.title ? (
          <p id="review-title-error" className="field-error">
            {errors.title.message}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor="review-body" className="field-label">
          Your review (optional)
        </label>
        <textarea
          id="review-body"
          rows={6}
          className="field-input py-2"
          aria-invalid={errors.body ? 'true' : undefined}
          aria-describedby={errors.body ? 'review-body-error' : 'review-body-count'}
          {...register('body')}
        />
        {errors.body ? (
          <p id="review-body-error" className="field-error">
            {errors.body.message}
          </p>
        ) : (
          <p id="review-body-count" className="mt-1.5 text-xs text-muted">
            {body.length}/{MAX_BODY}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          {isSubmitting ? 'Sending...' : 'Submit review'}
        </button>
        <Link to={`/account/orders/${encodeURIComponent(orderNumber)}`} className="btn btn-outline">
          Cancel
        </Link>
      </div>
    </form>
  )
}

/** Review of one item of a delivered order (`POST /products/{productId}/reviews`); the review is moderated before it shows. */
export default function WriteReviewPage() {
  const { orderNumber = '', orderItemId = '' } = useParams()
  const { data: order, error, reload } = useAsync((signal) => ordersApi.get(orderNumber, signal), [orderNumber])
  const orderLink = `/account/orders/${encodeURIComponent(orderNumber)}`
  const item = order?.items.find((i) => String(i.id) === orderItemId)

  let body
  if (error) {
    body =
      error.code === 'ORDER_NOT_FOUND' ? (
        <EmptyState title="We could not find that order" action={{ label: 'View my orders', to: '/account/orders' }} />
      ) : (
        <ErrorBanner message={error.message} onRetry={reload} />
      )
  } else if (!order) {
    body = (
      <div role="status" aria-label="Loading" className="max-w-2xl space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  } else if (!item) {
    body = <EmptyState title="We could not find that item" message="It is not part of this order." action={{ label: 'Back to order', to: orderLink }} />
  } else if (!canReview(order.status)) {
    body = (
      <div className="max-w-2xl border border-nude p-6" role="status">
        <p className="font-medium text-charcoal">You can review this piece once your order is delivered</p>
        <p className="mt-2 text-sm text-muted">Reviews come from verified buyers, so the form opens after delivery.</p>
        <Link to={orderLink} className="btn btn-outline mt-6">
          Back to order
        </Link>
      </div>
    )
  } else {
    body = (
      <>
        <div className="mb-8 flex max-w-2xl items-center gap-4">
          <Thumb src={item.imageUrl} className="h-24 w-[4.5rem]" />
          <div className="text-sm">
            <p className="font-medium text-charcoal">{item.productName}</p>
            <p className="mt-1 text-muted">{variantLabel(item)}</p>
          </div>
        </div>
        <ReviewForm item={item} orderNumber={orderNumber} />
      </>
    )
  }

  return (
    <>
      <Seo title="Write a review" noindex />
      <Link to={orderLink} className="mb-6 inline-block text-sm text-muted underline-offset-4 hover:text-charcoal hover:underline">
        &larr; Order {orderNumber}
      </Link>
      <h2 className="mb-6 font-serif text-3xl text-charcoal">Write a review</h2>
      {body}
    </>
  )
}
