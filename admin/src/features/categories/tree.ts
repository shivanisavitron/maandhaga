import type { Category } from '../../types/catalog'

export interface CategoryRow extends Category {
  depth: number
  parentName?: string
}

const byOrder = (a: Category, b: Category) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)

/** Flat admin list to parent-first display order with depth (a category whose parent is missing is shown as a root). */
export function toCategoryRows(list: Category[]): CategoryRow[] {
  const byId = new Map(list.map((c) => [c.id, c]))
  const childrenOf = new Map<number | null, Category[]>()
  for (const c of list) {
    const parent = c.parentId !== undefined && byId.has(c.parentId) ? c.parentId : null
    const bucket = childrenOf.get(parent) ?? []
    bucket.push(c)
    childrenOf.set(parent, bucket)
  }
  const out: CategoryRow[] = []
  const seen = new Set<number>()
  const walk = (parent: number | null, depth: number) => {
    for (const c of (childrenOf.get(parent) ?? []).sort(byOrder)) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push({ ...c, depth, parentName: c.parentId !== undefined ? byId.get(c.parentId)?.name : undefined })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** Ids of `id` and everything below it (none of these can become the parent of `id`). */
export function descendantIds(list: Category[], id: number): Set<number> {
  const out = new Set<number>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const c of list) {
      if (c.parentId !== undefined && out.has(c.parentId) && !out.has(c.id)) {
        out.add(c.id)
        grew = true
      }
    }
  }
  return out
}
