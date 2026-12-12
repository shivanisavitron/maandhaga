package com.maandhaga.service;

import com.maandhaga.dto.request.CheckoutQuoteRequest;
import com.maandhaga.dto.request.CheckoutRequest;
import com.maandhaga.dto.response.CheckoutQuoteDto;
import com.maandhaga.dto.response.OrderDto;

/**
 * Checkout of the signed-in user's server-side cart. Prices, coupon and totals always come from
 * {@link PricingService}; the client only chooses the address, the payment method and a note.
 */
public interface CheckoutService {

    /** The outcome of {@link #checkout}: {@code replayed} is true when an Idempotency-Key matched an earlier order. */
    record CheckoutResult(OrderDto order, boolean replayed) {
    }

    /**
     * Read-only price quote of the current cart for the chosen payment method. Never fails because of the cart
     * content or an unusable coupon: everything that would block checkout is listed in {@code blockers}.
     *
     * @throws com.maandhaga.exception.NotFoundException ADDRESS_NOT_FOUND when an address id is given that is not
     *         the user's
     */
    CheckoutQuoteDto quote(CheckoutQuoteRequest request);

    /**
     * Places the order in ONE transaction: locks the user (serializes double submits), revalidates the cart
     * (strict pricing, stock under row lock, COD rules, address ownership), snapshots items and address, redeems the
     * coupon atomically, creates the payment, writes the history row, clears the cart and mails the confirmation
     * after commit. An unusable cart, coupon or stock rolls everything back with a 422 business error.
     *
     * @param idempotencyKey optional client key (1..100 chars of letters, digits, {@code . _ : -}); a repeat with
     *                       the same key returns the first order ({@code replayed=true}) instead of a second one
     */
    CheckoutResult checkout(CheckoutRequest request, String idempotencyKey);
}
