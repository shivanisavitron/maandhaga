import clsx from 'clsx'
import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { uiActions, type Toast } from '../../features/ui/slice'
import { Icon } from './Icon'

const tones = {
  success: 'border-success/40 text-success',
  error: 'border-danger/40 text-danger',
  info: 'border-nude text-charcoal',
}

function ToastItem({ toast }: { toast: Toast }) {
  const dispatch = useAppDispatch()
  useEffect(() => {
    const t = window.setTimeout(() => dispatch(uiActions.toastDismissed(toast.id)), toast.tone === 'error' ? 8000 : 4500)
    return () => window.clearTimeout(t)
  }, [dispatch, toast.id, toast.tone])
  return (
    <li className={clsx('flex items-start gap-3 rounded-sm border bg-brand-white px-4 py-3 text-sm shadow-lg', tones[toast.tone])}>
      <Icon name={toast.tone === 'error' ? 'alert' : 'check'} size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1 text-charcoal">{toast.message}</span>
      <button type="button" aria-label="Dismiss notification" className="text-muted hover:text-charcoal" onClick={() => dispatch(uiActions.toastDismissed(toast.id))}>
        <Icon name="close" size={14} />
      </button>
    </li>
  )
}

/** Polite live region; errors are announced assertively through role=alert on the banner they relate to. */
export function ToastViewport() {
  const toasts = useAppSelector((s) => s.ui.toasts)
  return (
    <ul aria-live="polite" aria-label="Notifications" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 [&>li]:pointer-events-auto">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </ul>
  )
}
