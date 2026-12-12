import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { logout } from '../../features/auth/slice'
import { highestRole, roleLabel } from '../../utils/roles'
import { Icon } from '../common/Icon'

/** Account button in the top bar: name, role and sign out. */
export function UserMenu() {
  const user = useAppSelector((s) => s.auth.user)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null
  const initial = (user.name || user.email).trim().charAt(0).toUpperCase()

  async function signOut() {
    setBusy(true)
    await dispatch(logout())
    navigate('/login', { replace: true })
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-sm px-2 py-1.5 transition-colors duration-150 hover:bg-beige"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-nude/60 text-sm font-medium text-charcoal" aria-hidden="true">
          {initial}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm leading-tight text-charcoal">{user.name}</span>
          <span className="block text-xs leading-tight text-muted">{roleLabel(highestRole(user))}</span>
        </span>
        <Icon name="chevronDown" size={14} className="text-muted" />
      </button>
      {open ? (
        <div role="menu" aria-label="Account" className="absolute right-0 z-30 mt-1 w-60 rounded-sm border border-nude/50 bg-brand-white py-1 shadow-lg">
          <div className="border-b border-nude/50 px-4 py-3">
            <p className="truncate text-sm font-medium text-charcoal">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            disabled={busy}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-charcoal transition-colors hover:bg-beige disabled:opacity-50"
          >
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}
