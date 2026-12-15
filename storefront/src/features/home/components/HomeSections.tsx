import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronIcon } from '../../../components/common/icons'
import { StarRating } from '../../../components/common/StarRating'
import { NewsletterForm } from '../../../components/common/NewsletterForm'
import { ProductGrid } from '../../../components/common/ProductGrid'
import { useSiteConfig } from '../../../app/siteConfigContext'
import type { CategoryNode, Collection, FestiveData, HomeSection, ProductCardData, Testimonial } from '../../../types/catalog'
import { mediaUrl } from '../../../utils/url'
import { BannerCtas } from './HeroCarousel'

export function SectionHeading({ title, subtitle, action, id }: { title?: string; subtitle?: string; action?: { label: string; to: string }; id: string }) {
  if (!title && !subtitle) return null
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
      <div>
        {title ? (
          <h2 id={id} className="font-serif text-3xl text-charcoal lg:text-4xl">
            {title}
          </h2>
        ) : null}
        {subtitle ? <p className="mt-2 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action ? (
        <Link to={action.to} className="text-xs uppercase tracking-[0.18em] text-charcoal underline underline-offset-8 hover:text-muted">
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

function Section({ section, children, tone = 'white' }: { section: HomeSection; children: ReactNode; tone?: 'white' | 'beige' }) {
  return (
    <section aria-labelledby={`home-${section.key}`} className={tone === 'beige' ? 'bg-beige py-16 lg:py-24' : 'py-16 lg:py-24'}>
      <div className="container-page">{children}</div>
    </section>
  )
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

/** Compact, horizontally scrolling strip of rounded photo tiles with the category name on a gradient (shown right under the hero). */
function CategoriesSection({ section }: { section: HomeSection }) {
  const categories = asArray<CategoryNode>(section.data)
  const listRef = useRef<HTMLUListElement>(null)
  if (categories.length === 0) return null
  const scrollNext = () => listRef.current?.scrollBy({ left: listRef.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section aria-labelledby={`home-${section.key}`} className="relative py-6 lg:py-8">
      <div className="container-page relative">
        <h2 id={`home-${section.key}`} className="sr-only">
          {section.title || 'Shop by category'}
        </h2>
        <ul ref={listRef} className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden">
          {categories.map((c) => {
            const image = mediaUrl(c.imageUrl)
            return (
              <li key={c.id} className="w-[7.5rem] shrink-0 snap-start sm:w-40 lg:w-44">
                <Link to={`/shop?category=${encodeURIComponent(c.slug)}`} className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-beige">
                  {image ? <img src={image} alt="" width={480} height={640} loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105" /> : null}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-2 pt-8 text-center text-sm font-medium text-white sm:text-base">{c.name}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <button
          type="button"
          aria-label="Scroll categories"
          onClick={scrollNext}
          className="absolute right-0 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-brand-white text-charcoal shadow-md lg:flex"
        >
          <ChevronIcon direction="right" />
        </button>
      </div>
    </section>
  )
}

function ProductsSection({ section, viewAll, tone }: { section: HomeSection; viewAll: string; tone?: 'white' | 'beige' }) {
  const products = asArray<ProductCardData>(section.data)
  if (products.length === 0) return null
  return (
    <Section section={section} tone={tone}>
      <SectionHeading id={`home-${section.key}`} title={section.title} subtitle={section.subtitle} action={{ label: 'View all', to: viewAll }} />
      <ProductGrid products={products} />
    </Section>
  )
}

function CollectionsSection({ section }: { section: HomeSection }) {
  const collections = asArray<Collection>(section.data).filter((c) => c.products.length > 0 || c.imageUrl)
  if (collections.length === 0) return null
  return (
    <Section section={section}>
      <SectionHeading id={`home-${section.key}`} title={section.title} subtitle={section.subtitle} />
      <div className="space-y-20">
        {collections.map((c) => {
          const image = mediaUrl(c.imageUrl)
          return (
            <article key={c.id} aria-label={c.name}>
              <div className="grid items-center gap-8 lg:grid-cols-12">
                {image ? (
                  <div className="aspect-[16/10] overflow-hidden bg-beige lg:col-span-5 lg:aspect-[4/5]">
                    <img src={image} alt="" width={800} height={1000} loading="lazy" className="h-full w-full object-cover" />
                  </div>
                ) : null}
                <div className={image ? 'lg:col-span-7' : 'lg:col-span-12'}>
                  <h3 className="font-serif text-3xl text-charcoal">{c.name}</h3>
                  {c.description ? <p className="mt-2 max-w-xl text-sm text-muted">{c.description}</p> : null}
                  {c.products.length > 0 ? <ProductGrid products={c.products.slice(0, 4)} columns={3} className="mt-8 lg:grid-cols-4" /> : null}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </Section>
  )
}

function FestiveSection({ section }: { section: HomeSection }) {
  const data = (section.data ?? {}) as Partial<FestiveData>
  const banner = asArray<FestiveData['banners'][number]>(data.banners)[0]
  const products = asArray<ProductCardData>(data.products)
  if (!banner && products.length === 0) return null
  const image = mediaUrl(banner?.imageUrl)
  return (
    <Section section={section}>
      <SectionHeading id={`home-${section.key}`} title={section.title} subtitle={section.subtitle} />
      {banner ? (
        <div className="relative mb-12 min-h-[22rem] overflow-hidden bg-beige">
          {image ? <img src={image} alt="" width={1600} height={640} loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : null}
          <div className="relative flex min-h-[22rem] items-center p-6 sm:p-12">
            <div className="max-w-md bg-brand-white/90 p-6 sm:p-8">
              {banner.title ? <h3 className="font-serif text-3xl text-charcoal">{banner.title}</h3> : null}
              {banner.subtitle ? <p className="mt-3 text-sm text-charcoal">{banner.subtitle}</p> : null}
              <BannerCtas banner={banner} className="mt-6" />
            </div>
          </div>
        </div>
      ) : null}
      {products.length > 0 ? <ProductGrid products={products} /> : null}
    </Section>
  )
}

function TestimonialsSection({ section }: { section: HomeSection }) {
  const items = asArray<Testimonial>(section.data)
  if (items.length === 0) return null
  return (
    <Section section={section} tone="beige">
      <SectionHeading id={`home-${section.key}`} title={section.title} subtitle={section.subtitle} />
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {items.map((t) => {
          const avatar = mediaUrl(t.avatarUrl)
          return (
            <li key={t.id} className="flex flex-col bg-brand-white p-8">
              {t.rating ? <StarRating rating={t.rating} /> : null}
              <blockquote className="mt-4 flex-1 font-serif text-xl leading-relaxed text-charcoal">&ldquo;{t.quote}&rdquo;</blockquote>
              <footer className="mt-6 flex items-center gap-3">
                {avatar ? <img src={avatar} alt="" width={40} height={40} loading="lazy" className="h-10 w-10 rounded-full object-cover" /> : null}
                <div>
                  <p className="text-sm font-medium text-charcoal">{t.customerName}</p>
                  {t.location ? <p className="text-xs text-muted">{t.location}</p> : null}
                </div>
              </footer>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function NewsletterSection({ section }: { section: HomeSection }) {
  const { config } = useSiteConfig()
  const title = section.title ?? config.newsletter.title
  const subtitle = section.subtitle ?? config.newsletter.subtitle
  return (
    <section aria-labelledby={`home-${section.key}`} className="py-16 lg:py-24">
      <div className="container-page max-w-2xl text-center">
        {title ? (
          <h2 id={`home-${section.key}`} className="font-serif text-3xl text-charcoal lg:text-4xl">
            {title}
          </h2>
        ) : null}
        {subtitle ? <p className="mt-3 text-sm text-muted">{subtitle}</p> : null}
        <NewsletterForm className="mx-auto mt-8 max-w-md text-left" />
      </div>
    </section>
  )
}

/** Renders one homepage section by its `key`; unknown keys and sections without data render nothing. */
export function HomeSectionView({ section }: { section: HomeSection }) {
  switch (section.key) {
    case 'categories':
      return <CategoriesSection section={section} />
    case 'new_arrivals':
      return <ProductsSection section={section} viewAll="/shop?sort=newest" />
    case 'best_sellers':
      return <ProductsSection section={section} viewAll="/shop?sort=popular" tone="beige" />
    case 'collections':
      return <CollectionsSection section={section} />
    case 'festive':
      return <FestiveSection section={section} />
    case 'testimonials':
      return <TestimonialsSection section={section} />
    case 'newsletter':
      return <NewsletterSection section={section} />
    default:
      return null
  }
}
