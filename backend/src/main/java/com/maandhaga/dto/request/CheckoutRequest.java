package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.PaymentMethod;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * POST checkout body. Only the address, the payment method and a note come from the client; items, prices, coupon
 * and totals are always taken from the server-side cart. Unknown properties (for example a forged {@code total}) are
 * ignored.
 */
public record CheckoutRequest(
        @NotNull(message = "is required") Long addressId,
        PaymentMethod paymentMethod,
        @Size(max = 500, message = "must be at most 500 characters") String customerNote) {
}
