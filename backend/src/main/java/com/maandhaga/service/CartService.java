package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.CartItemRequest;
import com.maandhaga.dto.response.CartDto;
import com.maandhaga.dto.response.CartMergeResultDto;

/**
 * The signed-in user's persistent cart (one per user, created lazily by the first write). Every method acts on
 * {@code CurrentUser.requireId()}; other users' items are never reachable (404 CART_ITEM_NOT_FOUND). Mutations of
 * one user are serialized with a row lock on the user, so concurrent requests cannot create two carts or lose
 * quantity updates.
 * <p>Error codes: 404 VARIANT_NOT_FOUND, 404 CART_ITEM_NOT_FOUND, 422 PRODUCT_UNAVAILABLE, OUT_OF_STOCK,
 * INSUFFICIENT_STOCK, MAX_QUANTITY_EXCEEDED, and the COUPON_* codes of {@link CouponService}.
 */
public interface CartService {

    /** The cart with lines, availability and a lenient price summary (an unusable coupon never makes this fail). */
    CartDto get();

    /** Adds {@code quantity} of the variant (merging with an existing line); the new total must respect stock and the per-item maximum. */
    CartDto addItem(CartItemRequest request);

    /** Sets the absolute quantity of one of the user's lines. Lowering is always allowed. */
    CartDto updateItem(long itemId, int quantity);

    CartDto removeItem(long itemId);

    /** Validates the code against the current cart (strict) and attaches it. */
    CartDto applyCoupon(String code);

    CartDto removeCoupon();

    /**
     * Merges guest items idempotently: per variant the resulting quantity is {@code max(existing, guest)} (never
     * a sum, never lowering an existing line), clamped to stock and the per-item maximum. Unusable items are
     * skipped and reported.
     */
    CartMergeResultDto merge(List<CartItemRequest> guestItems);

    /** Empties the user's cart and detaches its coupon (used by checkout after the order is placed). No-op without a cart. */
    void clear(long userId);
}
