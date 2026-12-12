import clsx from 'clsx'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './ui'

interface OverlayProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  /** `modal` is centred, `drawer` slides in from the right. */
  variant?: 'modal' | 'drawer'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Disable Esc/backdrop dismissal (e.g. while a request is running). */
  dismissible?: boolean
  footer?: ReactNode
  children: ReactNode
}

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl' }

/** Open overlays, innermost last: only the top one reacts to the keyboard (an image picker inside a form dialog). */
const openStack: symbol[] = []

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Accessible dialog: role=dialog, aria-modal, labelled, Esc closes, focus is trapped and restored. */
export function Overlay({ open, onClose, title, description, variant = 'modal', size = 'md', dismissible = true, footer, children }: OverlayProps) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  useEffect(() => {
    onCloseRef.current = onClose
    dismissibleRef.current = dismissible
  })

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const first = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel)?.focus()
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const me = Symbol('overlay')
    openStack.push(me)

    function onKey(e: KeyboardEvent) {
      if (openStack[openStack.length - 1] !== me) return
      if (e.key === 'Escape' && dismissibleRef.current) {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (nodes.length === 0) {
        e.preventDefault()
        return
      }
      const firstNode = nodes[0]
      const lastNode = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault()
        lastNode.focus()
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault()
        firstNode.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const at = openStack.indexOf(me)
      if (at >= 0) openStack.splice(at, 1)
      document.body.style.overflow = originalOverflow
      previouslyFocused?.focus?.()
    }
  }, [open])

  if (!open) return null
  const drawer = variant === 'drawer'
  return createPortal(
    <div className={clsx('fixed inset-0 z-50 flex', drawer ? 'justify-end' : 'items-center justify-center p-4')}>
      <div className="absolute inset-0 bg-charcoal/40" onClick={dismissible ? onClose : undefined} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={clsx(
          'relative flex w-full flex-col bg-brand-white shadow-xl outline-none',
          drawer ? 'h-full max-w-md sm:max-w-lg' : clsx('max-h-[90vh] rounded-sm', widths[size]),
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-nude/50 px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-serif text-2xl font-medium text-charcoal">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0.5 text-sm text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton icon="close" label="Close" onClick={onClose} disabled={!dismissible} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-nude/50 px-6 py-4">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
