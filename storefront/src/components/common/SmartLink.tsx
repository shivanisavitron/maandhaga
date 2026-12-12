import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isInternalPath, isSafeHref } from '../../utils/url'

interface SmartLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string
  openInNewTab?: boolean
  children: ReactNode
}

/**
 * CMS-provided links may be relative paths, https, mailto or tel. Relative paths use the router (no reload); everything
 * else is a plain anchor (new tab with rel="noopener noreferrer" when asked). Unsafe schemes render as plain text.
 */
export function SmartLink({ to, openInNewTab, children, ...rest }: SmartLinkProps) {
  if (!isSafeHref(to)) return <span className={rest.className}>{children}</span>
  const target = to.trim()
  if (isInternalPath(target) && !openInNewTab) {
    return (
      <Link to={target} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={target} {...(openInNewTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
      {children}
    </a>
  )
}
