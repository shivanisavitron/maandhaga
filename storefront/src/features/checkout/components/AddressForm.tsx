import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toApiError } from '../../../api/client'
import { ErrorBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import type { Address } from '../../../types/checkout'
import { addressApi } from '../api'
import { addressSchema, toAddressInput, type AddressFormValues } from '../addressSchema'
import { checkoutErrorMessage } from '../checkoutErrors'
import { INDIAN_STATES } from '../indianStates'

interface AddressFormProps {
  /** Called with the address the server created. */
  onSaved: (address: Address) => void
  onCancel?: () => void
  /** The first address becomes the default automatically. */
  firstAddress?: boolean
  defaultName?: string
  defaultPhone?: string
}

const FIELDS = ['fullName', 'phone', 'line1', 'line2', 'landmark', 'city', 'state', 'pincode', 'type', 'isDefault'] as const

/** Add-a-delivery-address form (Indian mobile + 6-digit PIN validation, state list). Posts to `POST /me/addresses`. */
export function AddressForm({ onSaved, onCancel, firstAddress, defaultName = '', defaultPhone = '' }: AddressFormProps) {
  const stateId = useId()
  const typeId = useId()
  const [banner, setBanner] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { fullName: defaultName, phone: defaultPhone, line1: '', line2: '', landmark: '', city: '', state: '', pincode: '', type: 'HOME', isDefault: Boolean(firstAddress) },
  })

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      onSaved(await addressApi.create(toAddressInput(values)))
    } catch (e) {
      const err = toApiError(e)
      let mapped = false
      for (const fe of err.fieldErrors) {
        if ((FIELDS as readonly string[]).includes(fe.field)) {
          setError(fe.field as keyof AddressFormValues, { message: fe.message })
          mapped = true
        }
      }
      if (!mapped) setBanner(checkoutErrorMessage(err.code, err.message, err.status))
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate aria-label="New delivery address" className="space-y-5">
      {banner ? <ErrorBanner message={banner} /> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Full name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        <TextField
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          hint="10-digit Indian mobile number"
          error={errors.phone?.message}
          {...register('phone')}
        />
      </div>
      <TextField label="Address line 1" autoComplete="address-line1" hint="House / flat number, building, street" error={errors.line1?.message} {...register('line1')} />
      <TextField label="Address line 2 (optional)" autoComplete="address-line2" error={errors.line2?.message} {...register('line2')} />
      <TextField label="Landmark (optional)" error={errors.landmark?.message} {...register('landmark')} />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField label="City" autoComplete="address-level2" error={errors.city?.message} {...register('city')} />
        <div>
          <label htmlFor={stateId} className="field-label">
            State
          </label>
          <select
            id={stateId}
            autoComplete="address-level1"
            className="field-input"
            aria-invalid={errors.state ? 'true' : undefined}
            aria-describedby={errors.state ? `${stateId}-error` : undefined}
            {...register('state')}
          >
            <option value="">Choose a state</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {errors.state ? (
            <p id={`${stateId}-error`} className="field-error">
              {errors.state.message}
            </p>
          ) : null}
        </div>
        <TextField label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} error={errors.pincode?.message} {...register('pincode')} />
      </div>
      <div className="grid items-end gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={typeId} className="field-label">
            Address type
          </label>
          <select id={typeId} className="field-input" {...register('type')}>
            <option value="HOME">Home</option>
            <option value="WORK">Work</option>
            <option value="OTHER">Other</option>
          </select>
        </div>
        {firstAddress ? null : (
          <label className="flex min-h-11 items-center gap-3 text-sm text-charcoal">
            <input type="checkbox" className="h-4 w-4 accent-charcoal" {...register('isDefault')} />
            Make this my default address
          </label>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          {isSubmitting ? 'Saving...' : 'Save address'}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className="btn btn-outline">
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  )
}
