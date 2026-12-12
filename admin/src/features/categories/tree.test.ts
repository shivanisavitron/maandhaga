import type { Category } from '../../types/catalog'
import { descendantIds, toCategoryRows } from './tree'

const c = (id: number, name: string, parentId?: number, sortOrder = 0): Category => ({
  id,
  name,
  slug: name.toLowerCase(),
  parentId,
  sortOrder,
  active: true,
  showOnHome: false,
  productCount: 0,
  children: [],
})
const list = [c(3, 'Anarkali', 1), c(1, 'Kurtis', undefined, 1), c(2, 'Sarees', undefined, 2), c(4, 'Deep', 3), c(9, 'Orphan', 99, 5)]

describe('category tree helpers', () => {
  it('orders parents before children with depth', () => {
    expect(toCategoryRows(list).map((r) => `${r.depth}:${r.name}`)).toEqual(['0:Kurtis', '1:Anarkali', '2:Deep', '0:Sarees', '0:Orphan'])
  })
  it('collects a category and all its descendants', () => {
    expect([...descendantIds(list, 1)].sort()).toEqual([1, 3, 4])
    expect([...descendantIds(list, 2)]).toEqual([2])
  })
})
