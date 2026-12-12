import { Helmet } from 'react-helmet-async'
import { useSiteConfig } from '../../app/siteConfigContext'
import { safeJsonLd } from '../../utils/jsonLd'
import { absoluteUrl, mediaUrl } from '../../utils/url'

interface SeoProps {
  /** Page title; the brand name is appended by the site title template. Omit for the site default title. */
  title?: string
  description?: string
  /** Path + query used for the canonical link and og:url, e.g. `/shop?category=kurtis`. */
  path?: string
  image?: string
  type?: 'website' | 'product' | 'article'
  noindex?: boolean
  /** Structured data (schema.org) rendered as JSON-LD. */
  jsonLd?: Record<string, unknown>
}

export function Seo({ title, description, path, image, type = 'website', noindex, jsonLd }: SeoProps) {
  const { config } = useSiteConfig()
  const desc = description ?? config.seo.defaultDescription
  const img = mediaUrl(image)
  const canonical = path ? absoluteUrl(path) : undefined
  return (
    <Helmet>
      {title ? <title>{title}</title> : null}
      {desc ? <meta name="description" content={desc} /> : null}
      {canonical ? <link rel="canonical" href={canonical} /> : null}
      {noindex ? <meta name="robots" content="noindex, nofollow" /> : null}
      <meta property="og:type" content={type} />
      <meta property="og:title" content={title ? `${title} | ${config.brand.name}` : (config.seo.defaultTitle ?? config.brand.name)} />
      {desc ? <meta property="og:description" content={desc} /> : null}
      {canonical ? <meta property="og:url" content={canonical} /> : null}
      {img ? <meta property="og:image" content={img.startsWith('http') ? img : absoluteUrl(img)} /> : null}
      {jsonLd ? <script type="application/ld+json">{safeJsonLd(jsonLd)}</script> : null}
    </Helmet>
  )
}
