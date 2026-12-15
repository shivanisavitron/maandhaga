import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { SmartLink } from '../../../components/common/SmartLink'
import { ChevronIcon } from '../../../components/common/icons'
import type { Banner } from '../../../types/catalog'
import { cn } from '../../../utils/cn'
import { isSafeHref, mediaUrl } from '../../../utils/url'

const INTERVAL_MS = 2000

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Backgrounds of text slides (copy on the left, photos fade in from the right). */
const GRADIENTS = [
  'from-[#7b1e2b] via-[#a0522d] to-[#c9a24a]',
  'from-[#1f4d3a] via-[#2f6b52] to-[#8fb08c]',
  'from-[#3b2a5c] via-[#7a4a8a] to-[#d29ab5]',
  'from-[#8c2a1a] via-[#c0572b] to-[#e2a64a]',
] as const

/** Call-to-action buttons come straight from the banner data (`cta1*`, `cta2*`); a CTA without label or safe URL is omitted. */
export function BannerCtas({ banner, className, light }: { banner: Banner; className?: string; light?: boolean }) {
  const ctas = [
    { label: banner.cta1Label, url: banner.cta1Url, style: light ? 'btn-light' : 'btn-primary' },
    { label: banner.cta2Label, url: banner.cta2Url, style: light ? 'btn-outline border-white text-white hover:bg-white hover:text-charcoal' : 'btn-outline' },
  ].filter((c) => c.label && isSafeHref(c.url))
  if (ctas.length === 0) return null
  return (
    <div className={cn('flex flex-wrap gap-3', className)}>
      {ctas.map((c) => (
        <SmartLink key={c.label} to={c.url as string} className={cn('btn', c.style)}>
          {c.label}
        </SmartLink>
      ))}
    </div>
  )
}

export function HeroCarousel({ banners }: { banners: Banner[] }) {
  const count = banners.length
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [userPaused, setUserPaused] = useState(() => prefersReducedMotion())

  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count])

  useEffect(() => {
    if (count < 2 || paused || userPaused) return
    const id = setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS)
    return () => clearInterval(id)
  }, [count, paused, userPaused])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(index + 1)
    else if (e.key === 'ArrowLeft') go(index - 1)
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured collections"
      className="relative overflow-hidden bg-beige"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
    >
      <div className="relative h-56 sm:h-64 lg:h-[22rem]">
        {banners.map((b, i) => {
          const active = i === index
          const desktop = mediaUrl(b.imageUrl)
          const mobile = mediaUrl(b.mobileImageUrl)
          const Heading = i === 0 ? 'h1' : 'h2'
          const hasText = Boolean(b.title || b.subtitle || (b.cta1Label && isSafeHref(b.cta1Url)) || (b.cta2Label && isSafeHref(b.cta2Url)))
          return (
            <div
              key={b.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              className={cn('absolute inset-0 transition-opacity duration-700 ease-in-out', active ? 'opacity-100' : 'pointer-events-none opacity-0')}
            >
              {hasText ? <div aria-hidden className={cn('absolute inset-0 bg-gradient-to-r', GRADIENTS[i % GRADIENTS.length])} /> : null}
              <picture>
                {mobile ? <source media="(max-width: 767px)" srcSet={mobile} /> : null}
                <img
                  src={desktop}
                  alt={hasText ? '' : (b.title ?? 'Featured collection')}
                  width={1902}
                  height={352}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : undefined}
                  className={cn(
                    'absolute object-cover object-top transition-transform duration-[2400ms] ease-out',
                    hasText
                      ? 'inset-y-0 right-0 h-full w-[46%] [mask-image:linear-gradient(to_right,transparent,black_22%)] lg:w-[62%]'
                      : 'inset-0 h-full w-full',
                    active ? 'scale-105' : 'scale-100',
                  )}
                />
              </picture>
              {!hasText && isSafeHref(b.cta1Url) ? (
                <SmartLink to={b.cta1Url} aria-label="Shop this collection" className="absolute inset-0" tabIndex={active ? 0 : -1}>
                  <span className="sr-only">Shop this collection</span>
                </SmartLink>
              ) : null}
              {hasText ? (
                <div className="container-page relative flex h-full items-center">
                  <div className="max-w-[58%] text-white lg:max-w-[38rem]">
                    {b.title ? <Heading className="font-serif text-2xl uppercase leading-tight tracking-wide sm:text-4xl lg:text-5xl">{b.title}</Heading> : null}
                    {b.subtitle ? <p className="mt-2 text-xs leading-relaxed text-white/90 sm:mt-3 sm:text-base lg:text-lg">{b.subtitle}</p> : null}
                    <BannerCtas banner={b} light className="mt-3 sm:mt-6" />
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {count > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(index - 1)}
            className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center bg-brand-white/90 text-charcoal transition-colors hover:bg-brand-white sm:flex"
          >
            <ChevronIcon direction="left" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(index + 1)}
            className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center bg-brand-white/90 text-charcoal transition-colors hover:bg-brand-white sm:flex"
          >
            <ChevronIcon direction="right" />
          </button>
          <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-3">
            <div className="flex items-center gap-2 bg-brand-white/90 px-3 py-2">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => go(i)}
                  className={cn('h-2 w-2 rounded-full border border-charcoal transition-colors', i === index ? 'bg-charcoal' : 'bg-transparent')}
                />
              ))}
              <button
                type="button"
                aria-pressed={userPaused}
                onClick={() => setUserPaused((v) => !v)}
                className="ml-2 text-[0.6875rem] uppercase tracking-[0.14em] text-charcoal hover:underline"
              >
                {userPaused ? 'Play' : 'Pause'}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  )
}
