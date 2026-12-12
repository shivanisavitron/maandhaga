import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorCode, errorMessage, fieldErrorMap } from '../../../api/errors'
import { useToast } from '../../../app/hooks'
import { CheckboxField, SelectField, TextField } from '../../../components/common/fields'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Button, ButtonLink, Card, ErrorBanner, Notice, PageHeader, Skeleton } from '../../../components/common/ui'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useQuery } from '../../../hooks/useQuery'
import { couponsApi } from '../api'
import { COUPON_STATUS_TONE, couponRequest, couponToForm, emptyCouponForm, validateCoupon, type CouponForm, type CouponFormErrors } from '../logic'
import type { AdminCoupon, CouponType } from '../types'

/** Server error codes that belong to one field. */
const CODE_FIELDS: Record<string, keyof CouponForm> = {
  COUPON_CODE_EXISTS: 'code',
  INVALID_COUPON_VALUE: 'value',
  INVALID_COUPON_DATES: 'expiresAt',
}

const FORM_FIELDS: (keyof CouponForm)[] = ['code', 'description', 'type', 'value', 'maxDiscount', 'minOrderAmount', 'startsAt', 'expiresAt', 'usageLimit', 'perUserLimit', 'enabled']

function CouponEditor({ existing }: { existing?: AdminCoupon }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState<CouponForm>(existing ? couponToForm(existing) : emptyCouponForm)
  const [errors, setErrors] = useState<CouponFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function set<K extends keyof CouponForm>(key: K, value: CouponForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    const found = validateCoupon(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      const body = couponRequest(form)
      const saved = existing ? await couponsApi.update(existing.id, body) : await couponsApi.create(body)
      toast.success(existing ? `${saved.code} was saved.` : `${saved.code} was created.`)
      navigate('/coupons')
    } catch (err) {
      const code = errorCode(err)
      const mapped: CouponFormErrors = {}
      let banner: string | null = null
      if (code && CODE_FIELDS[code]) mapped[CODE_FIELDS[code]] = errorMessage(err)
      else {
        const fields = fieldErrorMap(err)
        const leftover: string[] = []
        for (const [field, message] of Object.entries(fields)) {
          if ((FORM_FIELDS as string[]).includes(field)) mapped[field as keyof CouponForm] = message
          else leftover.push(`${field}: ${message}`)
        }
        if (Object.keys(fields).length === 0) banner = errorMessage(err)
        else if (leftover.length > 0) banner = `${errorMessage(err)} (${leftover.join('; ')})`
      }
      setErrors(mapped)
      setFormError(banner)
      setBusy(false)
    }
  }

  const percent = form.type === 'PERCENT'

  return (
    <form onSubmit={submit} noValidate aria-label={existing ? 'Edit coupon' : 'New coupon'} className="space-y-6">
      {formError ? <ErrorBanner message={formError} /> : null}
      {existing ? (
        <Notice>
          This coupon has been used on <strong>{existing.usedCount}</strong> {existing.usedCount === 1 ? 'order' : 'orders'}. Changing the rules affects new orders only.
        </Notice>
      ) : null}

      <Card className="space-y-5 p-6">
        <h2 className="font-serif text-2xl text-charcoal">Discount</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Code"
            required
            autoComplete="off"
            maxLength={40}
            value={form.code}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
            error={errors.code}
            hint="Letters, digits, hyphens and underscores. Customers can type it in any case."
            inputClassName="font-mono uppercase tracking-wide"
          />
          <SelectField label="Type" required value={form.type} onChange={(e) => set('type', e.target.value as CouponType)}>
            <option value="PERCENT">Percentage off</option>
            <option value="FIXED">Fixed amount off</option>
          </SelectField>
          <TextField
            label={percent ? 'Percentage (%)' : 'Amount (₹)'}
            required
            inputMode="decimal"
            autoComplete="off"
            value={form.value}
            onChange={(e) => set('value', e.target.value)}
            error={errors.value}
            hint={percent ? 'Between 1 and 100.' : 'Taken off the cart subtotal, never more than the subtotal.'}
          />
          {percent ? (
            <TextField
              label="Maximum discount (₹)"
              inputMode="decimal"
              autoComplete="off"
              value={form.maxDiscount}
              onChange={(e) => set('maxDiscount', e.target.value)}
              error={errors.maxDiscount}
              hint="Optional cap on the discount of a single order."
            />
          ) : null}
          <TextField
            label="Minimum order (₹)"
            inputMode="decimal"
            autoComplete="off"
            value={form.minOrderAmount}
            onChange={(e) => set('minOrderAmount', e.target.value)}
            error={errors.minOrderAmount}
            hint="Cart subtotal needed to use the coupon. Empty means no minimum."
          />
        </div>
        <TextField label="Description" maxLength={255} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} hint="Internal note, for example the campaign it belongs to." />
      </Card>

      <Card className="space-y-5 p-6">
        <h2 className="font-serif text-2xl text-charcoal">Availability</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Starts" type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} error={errors.startsAt} hint="Empty means valid right away. Times are in your local time zone." />
          <TextField label="Expires" type="datetime-local" value={form.expiresAt} onChange={(e) => set('expiresAt', e.target.value)} error={errors.expiresAt} hint="Empty means it never expires." />
          <TextField label="Total usage limit" inputMode="numeric" autoComplete="off" value={form.usageLimit} onChange={(e) => set('usageLimit', e.target.value)} error={errors.usageLimit} hint="How many orders may use it in total. Empty means unlimited." />
          <TextField label="Limit per customer" inputMode="numeric" autoComplete="off" value={form.perUserLimit} onChange={(e) => set('perUserLimit', e.target.value)} error={errors.perUserLimit} hint="How many times one customer may use it. Empty means unlimited." />
        </div>
        <CheckboxField label="Enabled" hint="Disabled coupons are rejected at the cart and at checkout." checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <ButtonLink to="/coupons" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" loading={busy}>
          {existing ? 'Save coupon' : 'Create coupon'}
        </Button>
      </div>
    </form>
  )
}

export default function CouponFormPage() {
  const { id } = useParams()
  const editing = id !== undefined
  const couponId = Number(id)
  const valid = !editing || (Number.isInteger(couponId) && couponId > 0)
  const query = useQuery((signal) => couponsApi.get(couponId, signal), String(id), editing && valid)
  const coupon = query.data
  useDocumentTitle(editing ? (coupon ? `Edit ${coupon.code}` : 'Edit coupon') : 'New coupon')

  if (!valid) {
    return (
      <>
        <PageHeader title="Coupon not found" description="That coupon id is not valid." />
        <ButtonLink to="/coupons" variant="secondary">
          Back to coupons
        </ButtonLink>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={editing ? (coupon ? `Edit ${coupon.code}` : 'Edit coupon') : 'New coupon'}
        description={editing ? undefined : 'Set the discount, when it is valid and how often it can be used.'}
        actions={coupon ? <StatusBadge status={coupon.status} tone={COUPON_STATUS_TONE[coupon.status]} className="px-3 py-1 text-sm" /> : undefined}
      />
      <div className="max-w-3xl">
        {!editing ? <CouponEditor /> : null}
        {editing && coupon ? <CouponEditor key={coupon.id} existing={coupon} /> : null}
        {editing && !coupon && query.error ? <ErrorBanner message={query.error} onRetry={query.reload} /> : null}
        {editing && !coupon && !query.error ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading coupon">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : null}
      </div>
    </>
  )
}
