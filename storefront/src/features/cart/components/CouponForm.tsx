import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { cartApi } from '../../../api/cart'
import { errorMessage } from '../../../api/errors'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { formatMoney } from '../../../utils/formatMoney'
import { cartActions } from '../slice'

/**
 * Coupon box of the cart page. Signed in: `POST /cart/coupon` (the server validates against the subtotal and the user's
 * usage; its message is shown as is) and `DELETE /cart/coupon`. An applied coupon that became unusable is listed with the
 * server's reason and can be removed. Guests are asked to sign in (there is no server cart to attach a coupon to).
 */
export function CouponForm() {
  const id = useId()
  const dispatch = useAppDispatch()
  const authenticated = useAppSelector((s) => s.auth.status === 'authenticated')
  const coupon = useAppSelector((s) => s.cart.cart?.summary.coupon)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!authenticated) {
    return (
      <p className="text-sm text-muted">
        <Link to="/login?next=%2Fcart" className="text-charcoal underline underline-offset-4">
          Sign in
        </Link>{' '}
        to apply a coupon code.
      </p>
    )
  }

  const apply = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = code.trim()
    if (!trimmed) {
      setError('Enter a coupon code.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      dispatch(cartActions.cartReceived(await cartApi.applyCoupon(trimmed)))
      setCode('')
    } catch (err) {
      setError(errorMessage(err, 'Could not apply this coupon.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      dispatch(cartActions.cartReceived(await cartApi.removeCoupon()))
    } catch (err) {
      setError(errorMessage(err, 'Could not remove this coupon.'))
    } finally {
      setBusy(false)
    }
  }

  if (coupon) {
    return (
      <div>
        <div className="flex items-start justify-between gap-4 border border-nude px-4 py-3 text-sm">
          <div>
            <p className="text-charcoal">
              <span className="font-medium tracking-wide">{coupon.code}</span>
              {coupon.valid ? ' applied' : ' cannot be used'}
            </p>
            {coupon.valid ? (
              <p className="mt-0.5 text-xs text-muted">
                {coupon.description ? `${coupon.description}. ` : ''}You save {formatMoney(coupon.discountAmount)}.
              </p>
            ) : (
              <p role="alert" className="mt-0.5 text-xs text-danger">
                {coupon.reasonMessage ?? 'This coupon is no longer valid.'}
              </p>
            )}
          </div>
          <button type="button" onClick={remove} disabled={busy} aria-label={`Remove coupon ${coupon.code}`} className="text-xs underline underline-offset-4 disabled:opacity-50">
            Remove
          </button>
        </div>
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <form onSubmit={apply} noValidate>
      <label htmlFor={id} className="field-label">
        Coupon code
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setError(null)
          }}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="field-input uppercase"
        />
        <button type="submit" disabled={busy} className="btn btn-outline shrink-0 px-5">
          {busy ? 'Applying...' : 'Apply'}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </form>
  )
}
