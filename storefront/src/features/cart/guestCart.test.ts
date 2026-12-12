import { addToGuestLines, GUEST_CART_KEY, guestItemCount, loadGuestCart, saveGuestCart, toMergeItems } from './guestCart'

describe('guest cart', () => {
  it('adds new lines and sums quantities of the same variant up to the cap', () => {
    let lines = addToGuestLines([], { variantId: 5, quantity: 2, productName: 'Kurti' }, 10)
    lines = addToGuestLines(lines, { variantId: 5, quantity: 9 }, 10)
    lines = addToGuestLines(lines, { variantId: 7, quantity: 1 })
    expect(lines).toEqual([
      { variantId: 5, quantity: 10, productName: 'Kurti' },
      { variantId: 7, quantity: 1 },
    ])
    expect(guestItemCount(lines)).toBe(11)
  })

  it('persists to localStorage and ignores corrupt entries', () => {
    saveGuestCart([{ variantId: 5, quantity: 2 }])
    expect(JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? '[]')).toEqual([{ variantId: 5, quantity: 2 }])
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify([{ variantId: 5, quantity: 2 }, { variantId: 'x', quantity: 1 }, null, { variantId: 6, quantity: 0 }]))
    expect(loadGuestCart()).toEqual([{ variantId: 5, quantity: 2 }])
    window.localStorage.setItem(GUEST_CART_KEY, 'not json')
    expect(loadGuestCart()).toEqual([])
  })

  it('removes the key when the cart becomes empty', () => {
    saveGuestCart([{ variantId: 5, quantity: 2 }])
    saveGuestCart([])
    expect(window.localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('produces the exact POST /cart/merge payload', () => {
    expect(toMergeItems([{ variantId: 5, quantity: 2, productName: 'Kurti', unitPrice: 999 }])).toEqual([{ variantId: 5, quantity: 2 }])
  })
})
