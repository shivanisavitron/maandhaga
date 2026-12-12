import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { fieldErrorMap } from '../../../api/errors'
import { ErrorBanner } from '../../../components/common/feedback'
import { TextField } from '../../../components/common/TextField'
import type { Address } from '../../../types/checkout'
import { addressSchema, toAddressInput, type AddressFormValues } from '../../checkout/addressSchema'
import { INDIAN_STATES } from '../../checkout/indianStates'
import { accountApi } from '../api'
import { addressErrorMessage } from '../addressErrors'

interface AddressEditorProps {
  /** Present when editing; absent when adding a new address. */
  address?: Address
  /** The first address is always the default (the checkbox is hidden). */
  firstAddress?: boolean
  defaultName?: string
  defaultPhone?: string
  onSaved: (address: Address) => void
  onCancel: () => void
}

const FIELDS = ['fullName', 'phone', 'line1', 'line2', 'landmark', 'city', 'state', 'pincode', 'type', 'isDefault'] as const

/** Add or edit a saved address: `POST /me/addresses` or `PUT /me/addresses/{id}`, same validation as checkout. */
export function AddressEditor({ address, firstAddress, defaultName = '', defaultPhone = '', onSaved, onCancel }: AddressEditorProps) {
  const stateId = useId()
  const typeId = useId()
  const [banner, setBanner] = useState<string | null>(null)
  const editing = Boolean(address)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      fullName: address?.fullName ?? defaultName,
      phone: address?.phone ?? defaultPhone,
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      landmark: address?.landmark ?? '',
      city: address?.city ?? '',
      state: address?.state ?? '',
      pincode: address?.pincode ?? '',
      type: address?.type ?? 'HOME',
      isDefault: address?.isDefault ?? Boolean(firstAddress),
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      const input = toAddressInput(values)
      onSaved(address ? await accountApi.updateAddress(address.id, input) : await accountApi.createAddress(input))
    } catch (e) {
      const fields = fieldErrorMap(e)
      let mapped = false
      for (const [field, message] of Object.entries(fields)) {
        if ((FIELDS as readonly string[]).includes(field)) {
          setError(field as keyof AddressFormValues, { message })
          mapped = true
        }
      }
      if (!mapped) setBanner(addressErrorMessage(e))
    }
  })

  const label = editing ? 'Edit address' : 'New address'
  // `false` on the current default is ignored by the server, so the box is only offered where it can take effect.
  const showDefault = !firstAddress && !address?.isDefault

  return (
    <form onSubmit={onSubmit} noValidate aria-label={label} className="space-y-5 border border-nude p-5 sm:p-8">
      <h2 className="font-serif text-2xl text-charcoal">{label}</h2>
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
        {showDefault ? (
          <label className="flex min-h-11 items-center gap-3 text-sm text-charcoal">
            <input type="checkbox" className="h-4 w-4 accent-charcoal" {...register('isDefault')} />
            Make this my default address
          </label>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={isSubmitting} className="btn btn-primary">
          {isSubmitting ? 'Saving...' : editing ? 'Save changes' : 'Save address'}
        </button>
        <button type="button" onClick={onCancel} disabled={isSubmitting} className="btn btn-outline">
          Cancel
        </button>
      </div>
    </form>
  )
}
