/** Error codes of POST /checkout after which the bag (stock, coupon, availability) has to be re-read from the server. */
const CART_CODES = new Set(['OUT_OF_STOCK', 'INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE', 'MAX_QUANTITY_EXCEEDED', 'VARIANT_NOT_FOUND', 'CART_EMPTY'])

export function needsCartRefresh(code: string): boolean {
  return CART_CODES.has(code) || code.startsWith('COUPON_')
}

/** The server's message as a full sentence (adds a full stop when it has none). */
function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`
}

const REVIEW_BAG = 'We have updated your bag, please review it and try again.'

/** Friendly sentence for an API error code of checkout / quote / addresses; the server's own message is used where it is already specific. */
export function checkoutErrorMessage(code: string, serverMessage: string | undefined, status = 422): string {
  const server = serverMessage?.trim()
  switch (code) {
    case 'OUT_OF_STOCK':
      return `Sorry, one of the items in your bag has just sold out. ${REVIEW_BAG}`
    case 'INSUFFICIENT_STOCK':
      return `${sentence(server ?? 'There is not enough stock for one of your items')} ${REVIEW_BAG}`
    case 'PRODUCT_UNAVAILABLE':
    case 'VARIANT_NOT_FOUND':
      return `An item in your bag is no longer available. ${REVIEW_BAG}`
    case 'MAX_QUANTITY_EXCEEDED':
      return `${sentence(server ?? 'One of your items is above the maximum quantity per order')} ${REVIEW_BAG}`
    case 'CART_EMPTY':
      return 'Your bag is empty, so there is nothing to order.'
    case 'COD_DISABLED':
      return 'Cash on delivery is not available right now.'
    case 'COD_LIMIT_EXCEEDED':
      return server ?? 'Cash on delivery is not available for an order of this value.'
    case 'ONLINE_PAYMENTS_DISABLED':
    case 'PAYMENT_METHOD_UNAVAILABLE':
      return 'That payment method is not available. Please choose another.'
    case 'ADDRESS_NOT_FOUND':
      return 'We could not find that address. Please choose or add another one.'
    case 'ADDRESS_LIMIT_REACHED':
      return server ?? 'You have reached the maximum number of saved addresses.'
    case 'INVALID_IDEMPOTENCY_KEY':
      return 'Something went wrong while sending your order. Please try again.'
    case 'NETWORK_ERROR':
      return 'We could not reach the server, so we cannot tell whether your order went through. Please try again: retrying will not place a second order.'
    default:
      if (code.startsWith('COUPON_')) return `${sentence(server ?? 'Your coupon can no longer be used')} Review it in your bag.`
      if (status >= 500) return 'Something went wrong on our side. Please try again: retrying will not place a second order.'
      return server ?? 'We could not place your order. Please try again.'
  }
}
