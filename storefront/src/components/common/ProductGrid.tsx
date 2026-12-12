import type { ProductCardData } from '../../types/catalog'
import { cn } from '../../utils/cn'
import { Skeleton } from './feedback'
import { ProductCard } from './ProductCard'

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:gap-x-6'

export function ProductGrid({ products, columns = 4, className }: { products: ProductCardData[]; columns?: 3 | 4; className?: string }) {
  return (
    <ul className={cn(GRID, columns === 4 && 'lg:grid-cols-4', className)}>
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  )
}

export function ProductGridSkeleton({ count = 8, columns = 4 }: { count?: number; columns?: 3 | 4 }) {
  return (
    <div className={cn(GRID, columns === 4 && 'lg:grid-cols-4')} role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[3/4] w-full" />
          <Skeleton className="mt-4 h-3 w-1/3" />
          <Skeleton className="mt-2 h-5 w-4/5" />
          <Skeleton className="mt-2 h-4 w-1/2" />
        </div>
      ))}
    </div>
  )
}
