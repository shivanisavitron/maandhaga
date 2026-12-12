package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

import com.maandhaga.entity.enums.PaymentMethod;

/**
 * POST checkout/quote: server-computed totals of the current cart for the chosen payment method. {@code blockers}
 * lists everything that would make POST checkout fail right now; {@code canPlaceOrder} is true when it is empty.
 */
public record CheckoutQuoteDto(
        List<Line> items,
        int itemCount,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal shipping,
        BigDecimal codFee,
        BigDecimal taxIncluded,
        BigDecimal total,
        PricingResult.AppliedCoupon coupon,
        PaymentMethod paymentMethod,
        BigDecimal freeShippingThreshold,
        BigDecimal amountToFreeShipping,
        boolean hasIssues,
        boolean canPlaceOrder,
        List<Blocker> blockers,
        List<PaymentOption> paymentOptions) {

    public record Line(
            Long variantId,
            Long productId,
            String productName,
            String productSlug,
            String sku,
            String size,
            String color,
            String imageUrl,
            BigDecimal unitPrice,
            BigDecimal mrp,
            int quantity,
            BigDecimal lineTotal,
            boolean purchasable,
            List<PricingResult.Warning> warnings) {
    }

    public record Blocker(String code, String message) {
    }

    /** A payment method the checkout page may offer. ONLINE is only listed while online payments are enabled. */
    public record PaymentOption(
            PaymentMethod method,
            String label,
            boolean available,
            String reasonCode,
            String reasonMessage,
            BigDecimal fee,
            BigDecimal maxOrderAmount) {
    }
}
