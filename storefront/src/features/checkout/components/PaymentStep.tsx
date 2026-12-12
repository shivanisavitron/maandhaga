import { useId } from 'react'
import { ErrorBanner, Skeleton } from '../../../components/common/feedback'
import type { PaymentMethod, PaymentOption, Quote } from '../../../types/checkout'
import { cn } from '../../../utils/cn'
import { formatMoney } from '../../../utils/formatMoney'
import { unavailableReason } from '../paymentOptions'
import type { PlaceFailure } from '../slice'

interface PaymentStepProps {
  quote: Quote | null
  choices: PaymentOption[]
  method: PaymentMethod
  onMethod: (method: PaymentMethod) => void
  note: string
  onNote: (note: string) => void
  placing: boolean
  failure: PlaceFailure | null
  onPlace: () => void
}

function describe(option: PaymentOption): string {
  if (!option.available) return option.reasonMessage ?? 'Not available for this order.'
  if (option.method === 'COD') {
    const fee = option.fee && option.fee > 0 ? ` A ${formatMoney(option.fee, { compact: true })} cash on delivery fee applies.` : ''
    return `Pay in cash when your order arrives.${fee}`
  }
  return 'Pay securely online.'
}

/** Payment step: only the methods the server and the site config allow, an optional note, and the place-order button. */
export function PaymentStep({ quote, choices, method, onMethod, note, onNote, placing, failure, onPlace }: PaymentStepProps) {
  const noteId = useId()
  if (!quote) return <Skeleton className="h-32 w-full" />

  const selected = choices.find((c) => c.method === method)
  const reason = unavailableReason(choices)
  const canPlace = quote.canPlaceOrder && Boolean(selected?.available) && !placing

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="field-label">Payment method</legend>
        <div className="space-y-3">
          {choices.map((o) => (
            <label
              key={o.method}
              className={cn(
                'flex gap-3 border p-4 text-sm transition-colors duration-200',
                o.available ? 'cursor-pointer hover:border-charcoal' : 'cursor-not-allowed opacity-70',
                o.available && method === o.method ? 'border-charcoal bg-beige/50' : 'border-nude',
              )}
            >
              <input
                type="radio"
                name="payment-method"
                value={o.method}
                checked={method === o.method}
                disabled={!o.available}
                onChange={() => onMethod(o.method)}
                className="mt-1 h-4 w-4 shrink-0 accent-charcoal"
              />
              <span>
                <span className="block font-medium text-charcoal">{o.label}</span>
                <span className={cn('mt-1 block', o.available ? 'text-muted' : 'text-danger')}>{describe(o)}</span>
              </span>
            </label>
          ))}
        </div>
        {reason ? (
          <p role="alert" className="field-error">
            {reason}
          </p>
        ) : null}
      </fieldset>

      <div>
        <label htmlFor={noteId} className="field-label">
          Delivery note (optional)
        </label>
        <textarea
          id={noteId}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          maxLength={500}
          rows={3}
          className="field-input resize-y py-3"
          aria-describedby={`${noteId}-count`}
        />
        <p id={`${noteId}-count`} className="mt-1 text-right text-xs text-muted">
          {note.length}/500
        </p>
      </div>

      {quote.blockers.length > 0 ? (
        <ul role="alert" className="space-y-1 border border-danger px-4 py-3 text-sm text-danger">
          {quote.blockers.map((b) => (
            <li key={b.code}>{b.message}</li>
          ))}
        </ul>
      ) : null}
      {failure ? <ErrorBanner message={failure.message} /> : null}

      {selected?.available && selected.method === 'COD' ? (
        <p className="text-sm text-charcoal">
          You will pay <strong className="font-medium">{formatMoney(quote.total)}</strong> in cash when your order arrives.
        </p>
      ) : null}

      <button type="button" onClick={onPlace} disabled={!canPlace} className="btn btn-primary w-full sm:w-auto sm:min-w-64">
        {placing ? 'Placing your order...' : `Place order - ${formatMoney(quote.total)}`}
      </button>
    </div>
  )
}
