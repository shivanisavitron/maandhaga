import { useSiteConfig } from '../../app/siteConfigContext'
import { isSafeHref } from '../../utils/url'
import { SmartLink } from '../common/SmartLink'

/** Slim top bar driven by `announcement.*` of the site config (hidden when disabled or empty). */
export function AnnouncementBar() {
  const { config } = useSiteConfig()
  const { enabled, text, link } = config.announcement
  if (!enabled || !text) return null
  return (
    <div className="bg-charcoal text-brand-white" role="region" aria-label="Announcement">
      <p className="container-page py-2 text-center text-xs tracking-[0.14em]">
        {isSafeHref(link) ? (
          <SmartLink to={link} className="hover:underline hover:underline-offset-4">
            {text}
          </SmartLink>
        ) : (
          text
        )}
      </p>
    </div>
  )
}
