import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSiteConfig } from '../../app/siteConfigContext'
import { FALLBACK_POLICY_LINKS } from '../../config/defaults'
import type { MenuLink } from '../../types/site'
import { socialHref, type SocialKey } from '../../utils/social'
import { FacebookIcon, InstagramIcon, PinterestIcon, WhatsappIcon, YoutubeIcon } from '../common/icons'
import { NewsletterForm } from '../common/NewsletterForm'
import { SmartLink } from '../common/SmartLink'

const YEAR = new Date().getFullYear()

const SOCIAL: { key: SocialKey; label: string; icon: ReactNode }[] = [
  { key: 'instagram', label: 'Instagram', icon: <InstagramIcon /> },
  { key: 'facebook', label: 'Facebook', icon: <FacebookIcon /> },
  { key: 'pinterest', label: 'Pinterest', icon: <PinterestIcon /> },
  { key: 'youtube', label: 'YouTube', icon: <YoutubeIcon /> },
  { key: 'whatsapp', label: 'WhatsApp', icon: <WhatsappIcon /> },
]

function LinkColumn({ title, links }: { title: string; links: MenuLink[] }) {
  if (links.length === 0) return null
  return (
    <nav aria-label={title}>
      <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-charcoal">{title}</h2>
      <ul className="mt-5 space-y-3">
        {links.map((l) => (
          <li key={`${l.label}-${l.url}`}>
            <SmartLink to={l.url} openInNewTab={l.openInNewTab} className="text-sm text-muted transition-colors duration-200 hover:text-charcoal">
              {l.label}
            </SmartLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function Footer() {
  const { config } = useSiteConfig()
  const { menus, contact, brand } = config
  const help = menus.FOOTER_HELP.length > 0 || menus.FOOTER_COMPANY.length > 0 ? menus.FOOTER_HELP : FALLBACK_POLICY_LINKS
  const socials = SOCIAL.map((s) => ({ ...s, href: socialHref(s.key, config.social[s.key]) })).filter((s) => s.href)
  const hasContact = Boolean(contact.email || contact.phone || contact.address)

  return (
    <footer className="mt-24 bg-beige text-charcoal">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="font-serif text-3xl tracking-[0.3em]">{brand.name}</p>
          <p className="mt-4 max-w-xs font-serif text-lg text-charcoal">{brand.tagline}</p>
          {socials.length > 0 ? (
            <ul className="mt-6 flex gap-4" aria-label="Social media">
              {socials.map((s) => (
                <li key={s.key}>
                  <a
                    href={s.href ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${brand.name} on ${s.label}`}
                    className="text-charcoal transition-colors duration-200 hover:text-muted"
                  >
                    {s.icon}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-5">
          <LinkColumn title="Shop" links={menus.FOOTER_SHOP} />
          <LinkColumn title="Help" links={help} />
          <LinkColumn title="Company" links={menus.FOOTER_COMPANY} />
        </div>

        <div className="lg:col-span-3">
          <h2 className="text-xs font-medium uppercase tracking-[0.18em]">{config.newsletter.title ?? 'Newsletter'}</h2>
          {config.newsletter.subtitle ? <p className="mt-3 text-sm text-muted">{config.newsletter.subtitle}</p> : null}
          <NewsletterForm className="mt-4" />
        </div>
      </div>

      <div className="border-t border-nude">
        <div className="container-page flex flex-col gap-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          {hasContact ? (
            <address className="flex flex-col gap-1 not-italic sm:flex-row sm:flex-wrap sm:gap-x-6">
              {contact.email ? (
                <a href={`mailto:${contact.email}`} className="hover:text-charcoal">
                  {contact.email}
                </a>
              ) : null}
              {contact.phone ? (
                <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="hover:text-charcoal">
                  {contact.phone}
                </a>
              ) : null}
              {contact.address ? <span>{contact.address}</span> : null}
            </address>
          ) : (
            <Link to="/pages/contact" className="hover:text-charcoal">
              Contact us
            </Link>
          )}
          <p>
            &copy; {YEAR} {brand.name}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
