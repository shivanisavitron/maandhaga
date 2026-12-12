import { useState } from 'react'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import type { Address } from '../../../types/checkout'
import { cn } from '../../../utils/cn'
import { formatAddressLines } from '../addressFormat'
import { AddressForm } from './AddressForm'

interface AddressStepProps {
  addresses: Address[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
  selectedId: number | null
  onSelect: (id: number) => void
  onCreated: (address: Address) => void
  onContinue: () => void
  defaultName?: string
  defaultPhone?: string
}

/** Delivery step: pick a saved address (the default is preselected by the parent) or add a new one. */
export function AddressStep({ addresses, loading, error, onRetry, selectedId, onSelect, onCreated, onContinue, defaultName, defaultPhone }: AddressStepProps) {
  const [adding, setAdding] = useState(false)

  if (error && !addresses) return <ErrorBanner message={error} onRetry={onRetry} />
  if (loading && !addresses) {
    return (
      <div role="status" aria-label="Loading your addresses" className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  const list = addresses ?? []
  const showForm = adding || list.length === 0

  return (
    <div className="space-y-6">
      {list.length > 0 ? (
        <fieldset>
          <legend className="sr-only">Saved addresses</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((a) => {
              const checked = selectedId === a.id
              return (
                <label
                  key={a.id}
                  className={cn(
                    'relative flex cursor-pointer gap-3 border p-4 text-sm transition-colors duration-200 hover:border-charcoal',
                    checked ? 'border-charcoal bg-beige/50' : 'border-nude',
                  )}
                >
                  <input
                    type="radio"
                    name="delivery-address"
                    value={a.id}
                    checked={checked}
                    onChange={() => onSelect(a.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-charcoal"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-charcoal">
                      {a.fullName}
                      <span className="ml-2 text-xs font-normal uppercase tracking-wide text-muted">{a.type.toLowerCase()}</span>
                      {a.isDefault ? <span className="ml-2 text-xs font-normal text-muted">Default</span> : null}
                    </span>
                    <span className="mt-1 block text-muted">{formatAddressLines(a)}</span>
                    <span className="mt-1 block text-muted">Mobile {a.phone}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      ) : null}

      {showForm ? (
        <div>
          {list.length > 0 ? <h3 className="mb-4 font-serif text-xl text-charcoal">New address</h3> : null}
          <AddressForm
            firstAddress={list.length === 0}
            defaultName={defaultName}
            defaultPhone={defaultPhone}
            onSaved={(a) => {
              setAdding(false)
              onCreated(a)
            }}
            onCancel={list.length > 0 ? () => setAdding(false) : undefined}
          />
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="text-sm text-charcoal underline underline-offset-4">
          Add a new address
        </button>
      )}

      {!showForm ? (
        <button type="button" onClick={onContinue} disabled={selectedId === null} className="btn btn-primary">
          Deliver to this address
        </button>
      ) : null}
    </div>
  )
}
