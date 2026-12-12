import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../../api/errors'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { useSiteConfig } from '../../../app/siteConfigContext'
import { EmptyState, ErrorBanner } from '../../../components/common/feedback'
import { useAsync } from '../../../hooks/useAsync'
import type { Address } from '../../../types/checkout'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { useRefreshCart } from '../../cart/hooks'
import { addressApi, checkoutApi } from '../api'
import { formatAddressLines } from '../addressFormat'
import { needsCartRefresh } from '../checkoutErrors'
import { paymentChoices, resolveMethod } from '../paymentOptions'
import { checkoutActions, CHECKOUT_STEPS, placeOrder, type CheckoutStep } from '../slice'
import { fromQuote } from '../summaryModel'
import { AddressStep } from './AddressStep'
import { OrderSummary } from './OrderSummary'
import { PaymentStep } from './PaymentStep'

const TITLES: Record<CheckoutStep, string> = {
  details: 'Your details',
  address: 'Delivery address',
  review: 'Review your order',
  payment: 'Payment',
}

interface StepSectionProps {
  index: number
  title: string
  active: boolean
  done: boolean
  summary?: ReactNode
  onEdit: () => void
  children: ReactNode
}

function StepSection({ index, title, active, done, summary, onEdit, children }: StepSectionProps) {
  return (
    <li className="border-t border-nude py-7 first:border-t-0 first:pt-0" aria-current={active ? 'step' : undefined}>
      <div className="flex items-start justify-between gap-4">
        <h2 className={cn('flex items-baseline gap-3 font-serif text-2xl', active || done ? 'text-charcoal' : 'text-muted')}>
          <span className="text-sm tracking-widest" aria-hidden="true">
            {String(index).padStart(2, '0')}
          </span>
          {title}
        </h2>
        {done && !active ? (
          <button type="button" onClick={onEdit} aria-label={`Change ${title.toLowerCase()}`} className="text-xs text-muted underline underline-offset-4 hover:text-charcoal">
            Change
          </button>
        ) : null}
      </div>
      {done && !active && summary ? <div className="mt-3 pl-9 text-sm text-muted">{summary}</div> : null}
      {active ? <div className="mt-6 sm:pl-9">{children}</div> : null}
    </li>
  )
}

/**
 * The checkout wizard: details, delivery address, review (server quote), payment, place order. Every figure comes from
 * `POST /checkout/quote`; the order is placed with one `Idempotency-Key` per attempt (checkout slice). Rendered inside
 * `RequireAuth` by the `/checkout` route.
 */
export function CheckoutForm() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const { config } = useSiteConfig()
  const user = useAppSelector((s) => s.auth.user)
  const { step, addressId, paymentMethod, note, placing, failure } = useAppSelector((s) => s.checkout)
  const refreshCart = useRefreshCart()
  const [quoteNonce, setQuoteNonce] = useState(0)

  const addresses = useAsync((signal) => addressApi.list(signal), [])
  const quote = useAsync((signal) => checkoutApi.quote({ addressId: addressId ?? undefined, paymentMethod }, signal), [addressId, paymentMethod, quoteNonce])
  const addressList = addresses.data
  const q = quote.data

  // Preselect the default (or first) saved address; drop a selection that no longer exists.
  useEffect(() => {
    // While the list is being re-read (after saving a new address) it is stale: do not drop the fresh selection.
    if (!addressList || addresses.loading) return
    if (addressId !== null && addressList.some((a) => a.id === addressId)) return
    const pick = addressList.find((a) => a.isDefault) ?? addressList[0]
    dispatch(checkoutActions.addressSelected(pick ? pick.id : null))
  }, [addressList, addresses.loading, addressId, dispatch])

  const quoteErrorCode = quote.error?.code
  const reloadAddresses = addresses.reload
  useEffect(() => {
    // The selected address vanished server-side (deleted elsewhere): forget it and re-read the list.
    if (quoteErrorCode === 'ADDRESS_NOT_FOUND') {
      dispatch(checkoutActions.addressSelected(null))
      reloadAddresses()
    }
  }, [quoteErrorCode, dispatch, reloadAddresses])

  const choices = paymentChoices(q, config.business.payments.onlineEnabled)
  const resolved = resolveMethod(choices, paymentMethod)
  useEffect(() => {
    if (resolved !== paymentMethod) dispatch(checkoutActions.methodSelected(resolved))
  }, [resolved, paymentMethod, dispatch])

  const chosenAddress: Address | undefined = addressList?.find((a) => a.id === addressId)
  // Review and payment need an address; fall back to the address step when there is none.
  const current: CheckoutStep = (step === 'review' || step === 'payment') && addressId === null ? 'address' : step
  const go = (next: CheckoutStep) => dispatch(checkoutActions.stepChanged(next))
  const reached = CHECKOUT_STEPS.indexOf(current)

  const emptyBag = q !== null && (q.itemCount === 0 || q.blockers.some((b) => b.code === 'CART_EMPTY'))
  if (emptyBag) {
    return <EmptyState title="Your bag is empty" message="Add a few pieces to your bag before checking out." action={{ label: 'Continue shopping', to: '/shop' }} />
  }

  const place = async () => {
    const result = await dispatch(placeOrder())
    if (placeOrder.fulfilled.match(result)) {
      navigate(`/checkout/confirmation/${encodeURIComponent(result.payload.orderNumber)}`, { replace: true, state: { order: result.payload } })
      void refreshCart()
      return
    }
    if (placeOrder.rejected.match(result) && result.payload && needsCartRefresh(result.payload.code)) {
      // Stock, availability or the coupon changed: re-read the bag and the quote so the screen shows the truth.
      await refreshCart()
      setQuoteNonce((n) => n + 1)
    }
  }

  const blockers = q?.blockers ?? []

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_26rem] lg:items-start">
      <div>
        {quote.error && !q ? <ErrorBanner message={errorMessage(quote.error, 'Could not load your order.')} onRetry={quote.reload} className="mb-6" /> : null}
        <ol className="space-y-0" aria-label="Checkout steps">
          <StepSection
            index={1}
            title={TITLES.details}
            active={current === 'details'}
            done={reached > 0}
            onEdit={() => go('details')}
            summary={
              <>
                {user?.name} &middot; {user?.email}
              </>
            }
          >
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Name</dt>
                <dd className="text-charcoal">{user?.name}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Email</dt>
                <dd className="text-charcoal">{user?.email}</dd>
              </div>
              {user?.phone ? (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">Mobile</dt>
                  <dd className="text-charcoal">{user.phone}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-4 text-xs text-muted">
              Order updates are sent to this email. The delivery contact number comes from the address you choose next.{' '}
              <Link to="/account" className="underline underline-offset-4">
                Edit your details
              </Link>
            </p>
            <button type="button" onClick={() => go('address')} className="btn btn-primary mt-6">
              Continue
            </button>
          </StepSection>

          <StepSection
            index={2}
            title={TITLES.address}
            active={current === 'address'}
            done={reached > 1 && chosenAddress !== undefined}
            onEdit={() => go('address')}
            summary={
              chosenAddress ? (
                <>
                  <span className="text-charcoal">{chosenAddress.fullName}</span>, {formatAddressLines(chosenAddress)}
                </>
              ) : null
            }
          >
            <AddressStep
              addresses={addressList}
              loading={addresses.loading}
              error={addresses.error ? errorMessage(addresses.error, 'Could not load your addresses.') : null}
              onRetry={addresses.reload}
              selectedId={addressId}
              onSelect={(id) => dispatch(checkoutActions.addressSelected(id))}
              onCreated={(a) => {
                addresses.reload()
                dispatch(checkoutActions.addressSelected(a.id))
                go('review')
              }}
              onContinue={() => go('review')}
              defaultName={user?.name}
              defaultPhone={user?.phone}
            />
          </StepSection>

          <StepSection
            index={3}
            title={TITLES.review}
            active={current === 'review'}
            done={reached > 2}
            onEdit={() => go('review')}
            summary={q ? `${q.itemCount} ${q.itemCount === 1 ? 'item' : 'items'} - ${formatMoney(q.total)}` : null}
          >
            {blockers.length > 0 ? (
              <div role="alert" className="mb-6 border border-danger px-4 py-3 text-sm text-danger">
                <ul className="space-y-1">
                  {blockers.map((b) => (
                    <li key={b.code}>{b.message}</li>
                  ))}
                </ul>
                <Link to="/cart" className="mt-2 inline-block underline underline-offset-4">
                  Review your bag
                </Link>
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">Check the items and totals on the right. Prices, shipping and fees are confirmed by our server.</p>
            )}
            <button type="button" onClick={() => go('payment')} disabled={!q} className="btn btn-primary">
              Continue to payment
            </button>
          </StepSection>

          <StepSection index={4} title={TITLES.payment} active={current === 'payment'} done={false} onEdit={() => go('payment')}>
            <PaymentStep
              quote={q}
              choices={choices}
              method={paymentMethod}
              onMethod={(m) => dispatch(checkoutActions.methodSelected(m))}
              note={note}
              onNote={(n) => dispatch(checkoutActions.noteChanged(n))}
              placing={placing}
              failure={failure}
              onPlace={() => void place()}
            />
          </StepSection>
        </ol>
      </div>

      <div className="lg:sticky lg:top-28">
        <OrderSummary
          model={q ? fromQuote(q) : null}
          loading={quote.loading}
          shipping={q ? { freeShippingThreshold: q.freeShippingThreshold, amountToFreeShipping: q.amountToFreeShipping } : undefined}
          editable
        />
      </div>
    </div>
  )
}
