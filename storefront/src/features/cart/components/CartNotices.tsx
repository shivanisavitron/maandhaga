import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { cn } from '../../../utils/cn'
import { cartActions } from '../slice'

/** What the guest-cart merge changed (skipped or reduced lines), dismissible. Renders nothing without notices. */
export function CartNotices({ className }: { className?: string }) {
  const dispatch = useAppDispatch()
  const notices = useAppSelector((s) => s.cart.notices)
  if (notices.length === 0) return null
  return (
    <div role="status" className={cn('border border-nude bg-beige px-4 py-3 text-sm text-charcoal', className)}>
      <p className="font-medium">We updated your bag after you signed in.</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
        {notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <button type="button" onClick={() => dispatch(cartActions.noticesDismissed())} className="mt-2 text-xs underline underline-offset-4">
        Dismiss
      </button>
    </div>
  )
}
