package com.maandhaga.dto.response;

import java.util.List;

/** Result of POST cart/merge: the cart afterwards plus what happened to each guest item. */
public record CartMergeResultDto(CartDto cart, List<Entry> merged, List<Entry> skipped) {

    /**
     * @param requestedQuantity quantity the guest cart asked for
     * @param quantity          quantity now in the cart (0 for skipped items)
     * @param reason            skipped: why (VARIANT_NOT_FOUND, PRODUCT_UNAVAILABLE, OUT_OF_STOCK);
     *                          merged: only set when the quantity was reduced (MAX_QUANTITY_EXCEEDED, INSUFFICIENT_STOCK)
     */
    public record Entry(Long variantId, int requestedQuantity, int quantity, String reason) {
    }
}
