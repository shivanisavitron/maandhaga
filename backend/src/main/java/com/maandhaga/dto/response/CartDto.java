package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

/** The signed-in user's cart with a server-computed price summary. */
public record CartDto(
        Long id,
        List<Item> items,
        int itemCount,
        Summary summary) {

    /**
     * @param stockStatus IN_STOCK, LOW_STOCK, OUT_OF_STOCK or UNAVAILABLE (variant/product no longer sold)
     * @param maxQuantity units the customer may still choose: min(available stock, checkout.maxQtyPerItem)
     */
    public record Item(
            Long id,
            Long variantId,
            Long productId,
            String productName,
            String slug,
            String imageUrl,
            String sku,
            String size,
            String color,
            String colorHex,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal mrp,
            BigDecimal lineTotal,
            String stockStatus,
            int maxQuantity,
            boolean purchasable,
            List<PricingResult.Warning> warnings) {
    }

    public record Summary(
            BigDecimal subtotal,
            BigDecimal discount,
            BigDecimal shipping,
            BigDecimal codFee,
            BigDecimal taxIncluded,
            BigDecimal total,
            BigDecimal freeShippingThreshold,
            BigDecimal amountToFreeShipping,
            PricingResult.AppliedCoupon coupon,
            boolean hasIssues) {
    }
}
