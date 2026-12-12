import { Link } from 'react-router-dom'
import type { CategoryNode } from '../../types/catalog'
import { mediaUrl } from '../../utils/url'

export function CategoryCard({ category }: { category: Pick<CategoryNode, 'name' | 'slug' | 'imageUrl' | 'productCount'> }) {
  const image = mediaUrl(category.imageUrl)
  return (
    <Link to={`/shop?category=${encodeURIComponent(category.slug)}`} className="group block">
      <div className="aspect-[4/5] overflow-hidden bg-beige">
        {image ? (
          <img
            src={image}
            alt=""
            width={480}
            height={600}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : null}
      </div>
      <h3 className="mt-4 text-center font-serif text-xl text-charcoal group-hover:underline group-hover:underline-offset-4">{category.name}</h3>
      {typeof category.productCount === 'number' ? (
        <p className="mt-1 text-center text-xs uppercase tracking-[0.16em] text-muted">
          {category.productCount} {category.productCount === 1 ? 'piece' : 'pieces'}
        </p>
      ) : null}
    </Link>
  )
}
