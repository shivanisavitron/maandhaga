import type { ReactNode } from 'react'
import { Seo } from '../../../components/common/Seo'

/** Centered card used by the four auth pages. Auth pages are never indexed. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="container-page flex justify-center py-12 lg:py-20">
      <Seo title={title} noindex />
      <div className="w-full max-w-md">
        <h1 className="text-center font-serif text-4xl text-charcoal">{title}</h1>
        {subtitle ? <p className="mt-3 text-center text-sm text-muted">{subtitle}</p> : null}
        <div className="mt-10">{children}</div>
        {footer ? <div className="mt-8 text-center text-sm text-muted">{footer}</div> : null}
      </div>
    </div>
  )
}
