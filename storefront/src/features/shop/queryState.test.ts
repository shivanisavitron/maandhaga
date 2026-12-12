import { activeFilterCount, parseShopParams, toProductQuery, toSearchParams } from './queryState'

describe('shop query state', () => {
  it('parses the URL into filters (1-based page, comma lists, valid sort only)', () => {
    const s = parseShopParams(new URLSearchParams('q=%20silk%20&category=sarees&minPrice=500&maxPrice=2000&size=M,L&color=Red&inStock=true&sort=price_asc&page=3'))
    expect(s).toEqual({
      q: 'silk',
      category: 'sarees',
      minPrice: 500,
      maxPrice: 2000,
      sizes: ['M', 'L'],
      colors: ['Red'],
      inStock: true,
      sort: 'price_asc',
      page: 3,
    })
  })

  it('falls back to defaults for garbage values', () => {
    const s = parseShopParams(new URLSearchParams('minPrice=abc&maxPrice=-5&sort=cheapest&page=0&inStock=yes'))
    expect(s).toMatchObject({ minPrice: null, maxPrice: null, sort: null, page: 1, inStock: false })
  })

  it('builds the API query: page is 0-based, the page size is `limit`, `size` is the size filter', () => {
    const q = toProductQuery(parseShopParams(new URLSearchParams('size=M,L&page=2&q=kurti')))
    expect(q).toMatchObject({ q: 'kurti', size: ['M', 'L'], page: 1, limit: 12 })
  })

  it('does not send a sort unless the visitor picked one (relevance ranking for searches)', () => {
    expect(toProductQuery(parseShopParams(new URLSearchParams('q=kurti'))).sort).toBeUndefined()
    expect(toProductQuery(parseShopParams(new URLSearchParams('q=kurti&sort=popular'))).sort).toBe('popular')
  })

  it('round-trips through the URL and omits defaults', () => {
    const state = parseShopParams(new URLSearchParams('category=kurtis&color=Red,Teal&page=2'))
    expect(toSearchParams(state).toString()).toBe('category=kurtis&color=Red%2CTeal&page=2')
    expect(toSearchParams(parseShopParams(new URLSearchParams())).toString()).toBe('')
  })

  it('counts applied filters', () => {
    expect(activeFilterCount(parseShopParams(new URLSearchParams('category=a&size=M,L&minPrice=1&inStock=true&q=x')))).toBe(5)
  })
})
