import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { SmartLink } from '../../../components/common/SmartLink'
import { ChevronIcon } from '../../../components/common/icons'
import type { Banner } from '../../../types/catalog'
import { cn } from '../../../utils/cn'
import { isSafeHref, mediaUrl } from '../../../utils/url'

const INTERVAL_MS = 6500

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const POSITION = { LEFT: 'justify-start text-left', CENTER: 'justify-center text-center', RIGHT: 'justify-end text-left' } as const

/** Call-to-action buttons come straight from the banner data (`cta1*`, `cta2*`); a CTA without label or safe URL is omitted. */
export function BannerCtas({ banner, className }: { banner: Banner; className?: string }) {
  const ctas = [
    { label: banner.cta1Label, url: banner.cta1Url, style: 'btn-primary' },
    { label: banner.cta2Label, url: banner.cta2Url, style: 'btn-outline' },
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
      <div className="relative min-h-[28rem] sm:min-h-[32rem] lg:min-h-[38rem]">
        {banners.map((b, i) => {
          const active = i === index
          const desktop = mediaUrl(b.imageUrl)
          const mobile = mediaUrl(b.mobileImageUrl)
          const Heading = i === 0 ? 'h1' : 'h2'
          return (
            <div
              key={b.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              className={cn('absolute inset-0 transition-opacity duration-700', active ? 'opacity-100' : 'pointer-events-none opacity-0')}
            >
              <picture>
                {mobile ? <source media="(max-width: 767px)" srcSet={mobile} /> : null}
                <img
                  src={desktop}
                  alt=""
                  width={1600}
                  height={760}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : undefined}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </picture>
              <div className={cn('container-page relative flex h-full items-center py-10', POSITION[b.textPosition ?? 'LEFT'])}>
                <div className="max-w-lg bg-brand-white/90 p-6 sm:p-10">
                  {b.title ? <Heading className="font-serif text-4xl leading-tight text-charcoal sm:text-5xl">{b.title}</Heading> : null}
                  {b.subtitle ? <p className="mt-4 text-sm leading-relaxed text-charcoal sm:text-base">{b.subtitle}</p> : null}
                  <BannerCtas banner={b} className={cn('mt-8', b.textPosition === 'CENTER' && 'justify-center')} />
                </div>
              </div>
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
