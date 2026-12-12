import { cartItem, cartOf, emptyCart } from '../../test/commerceFixtures'
import { cartBlocksCheckout, describeMerge, freeShippingProgress, stockNote, toLineModels } from './cartLogic'
import { removeGuestLine, setGuestQuantity } from './guestCart'
import reducer, { cartActions, selectCartItemCount, type CartState } from './slice'

describe('toLineModels', () => {
  it('maps server items one to one and keeps the server line total', () => {
    const lines = toLineModels(true, cartOf([cartItem(1, { quantity: 3, lineTotal: 2997, maxQuantity: 4 })]), [{ variantId: 9, quantity: 1 }])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ source: 'server', itemId: 1, variantId: 201, quantity: 3, lineTotal: 2997, maxQuantity: 4, purchasable: true })
  })

  it('maps guest lines without any computed total and with a fallback quantity cap', () => {
    const lines = toLineModels(false, null, [
      { variantId: 5, quantity: 2, productName: 'Kurti', unitPrice: 999 },
      { variantId: 6, quantity: 1, maxQuantity: 3 },
    ])
    expect(lines[0]).toMatchObject({ source: 'guest', variantId: 5, productName: 'Kurti', unitPrice: 999, maxQuantity: 10 })
    expect(lines[0].lineTotal).toBeUndefined()
    expect(lines[1]).toMatchObject({ productName: 'Item in your bag', maxQuantity: 3 })
  })
})

describe('guest line edits', () => {
  const lines = [
    { variantId: 5, quantity: 2, maxQuantity: 4 },
    { variantId: 6, quantity: 1 },
  ]

  it('sets an absolute quantity clamped to 1..max', () => {
    expect(setGuestQuantity(lines, 5, 3)[0].quantity).toBe(3)
    expect(setGuestQuantity(lines, 5, 9)[0].quantity).toBe(4)
    expect(setGuestQuantity(lines, 5, 0)[0].quantity).toBe(1)
    expect(setGuestQuantity(lines, 6, 50)[1].quantity).toBe(50)
    expect(setGuestQuantity(lines, 404, 3)).toEqual(lines)
  })

  it('removes a line by variant', () => {
    expect(removeGuestLine(lines, 5)).toEqual([{ variantId: 6, quantity: 1 }])
  })
})

describe('free shipping progress (server figures only)', () => {
  it('shows the remaining amount and a ratio', () => {
    const p = freeShippingProgress({ subtotal: 1500, freeShippingThreshold: 2000, amountToFreeShipping: 500 })
    expect(p).toEqual({ ratio: 0.75, remaining: 500, unlocked: false })
  })

  it('is unlocked when the server reports nothing left, and hidden for an empty bag or no threshold', () => {
    expect(freeShippingProgress({ subtotal: 2500, freeShippingThreshold: 2000, amountToFreeShipping: 0 })).toEqual({ ratio: 1, remaining: 0, unlocked: true })
    expect(freeShippingProgress({ subtotal: 0, freeShippingThreshold: 2000, amountToFreeShipping: 0 })).toBeNull()
    expect(freeShippingProgress({ subtotal: 100, freeShippingThreshold: 0, amountToFreeShipping: 0 })).toBeNull()
  })
})

describe('stock notes and checkout gating', () => {
  it('describes low, out and unavailable lines', () => {
    expect(stockNote({ stockStatus: 'LOW_STOCK', maxQuantity: 2 })).toBe('Only 2 left')
    expect(stockNote({ stockStatus: 'OUT_OF_STOCK', maxQuantity: 0 })).toBe('Out of stock')
    expect(stockNote({ stockStatus: 'UNAVAILABLE', maxQuantity: 0 })).toBe('No longer available')
    expect(stockNote({ stockStatus: 'IN_STOCK', maxQuantity: 10 })).toBeNull()
  })

  it('blocks checkout for an empty bag or while the server reports issues', () => {
    expect(cartBlocksCheckout(null)).toBe(true)
    expect(cartBlocksCheckout(emptyCart())).toBe(true)
    expect(cartBlocksCheckout(cartOf([cartItem(1)], { hasIssues: true }))).toBe(true)
    expect(cartBlocksCheckout(cartOf([cartItem(1)]))).toBe(false)
  })
})

describe('describeMerge', () => {
  const guest = [
    { variantId: 1, quantity: 2, productName: 'Kurti One' },
    { variantId: 2, quantity: 7, productName: 'Kurti Two' },
    { variantId: 3, quantity: 1 },
  ]

  it('explains skipped and reduced lines with the guest names', () => {
    const notes = describeMerge(
      {
        merged: [
          { variantId: 1, requestedQuantity: 2, quantity: 2 },
          { variantId: 2, requestedQuantity: 7, quantity: 3, reason: 'INSUFFICIENT_STOCK' },
        ],
        skipped: [{ variantId: 3, requestedQuantity: 1, quantity: 0, reason: 'OUT_OF_STOCK' }],
      },
      guest,
    )
    expect(notes).toEqual([
      'An item from your bag is out of stock and was left out.',
      'Kurti Two: only 3 available, quantity reduced from 7.',
    ])
  })

  it('handles the per-item maximum and a missing answer', () => {
    expect(describeMerge({ merged: [{ variantId: 1, requestedQuantity: 20, quantity: 10, reason: 'MAX_QUANTITY_EXCEEDED' }], skipped: [] }, guest)).toEqual([
      'Kurti One: quantity limited to 10 per order.',
    ])
    expect(describeMerge({} as never, guest)).toEqual([])
  })
})

describe('cart reducer', () => {
  const start = (): CartState => reducer(undefined, { type: 'init' })

  it('stores the whole cart of every endpoint answer', () => {
    const cart = cartOf([cartItem(1)])
    const next = reducer(start(), cartActions.cartReceived(cart))
    expect(next.cart).toEqual(cart)
    expect(next.status).toBe('ready')
    expect(next.error).toBeNull()
  })

  it('keeps the cart on a failed refresh but records the error, and drops everything on sign-out', () => {
    let state = reducer(start(), cartActions.cartReceived(cartOf([cartItem(1)])))
    state = reducer(state, cartActions.noticesSet(['x']))
    state = reducer(state, cartActions.cartFailed('offline'))
    expect(state.cart).not.toBeNull()
    expect(state.error).toBe('offline')
    state = reducer(state, cartActions.cartCleared())
    expect(state.cart).toBeNull()
    expect(state.notices).toEqual([])
  })

  it('tracks notices and the last added variant', () => {
    let state = reducer(start(), cartActions.noticesSet(['a', 'b']))
    expect(state.notices).toEqual(['a', 'b'])
    state = reducer(state, cartActions.noticesDismissed())
    expect(state.notices).toEqual([])
    state = reducer(state, cartActions.itemAdded(55))
    expect(state.lastAddedVariantId).toBe(55)
    state = reducer(state, cartActions.addedDismissed())
    expect(state.lastAddedVariantId).toBeNull()
  })

  it('counts the bag badge from the server cart when signed in and from guest lines otherwise', () => {
    const cart = reducer(reducer(start(), cartActions.cartReceived(cartOf([cartItem(1, { quantity: 4 })]))), cartActions.guestReplaced([{ variantId: 9, quantity: 2 }]))
    expect(selectCartItemCount({ auth: { status: 'authenticated' } as never, cart })).toBe(4)
    expect(selectCartItemCount({ auth: { status: 'anonymous' } as never, cart })).toBe(2)
  })
})
