package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.PaymentMethod;

/**
 * POST checkout/quote body. Both fields are optional: without an address only the cart is priced, without a payment
 * method COD is assumed. The client never sends prices; the coupon is the one applied to the server-side cart.
 * Unknown properties (for example a forged {@code total}) are ignored.
 */
public record CheckoutQuoteRequest(Long addressId, PaymentMethod paymentMethod) {
}
