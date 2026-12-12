package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

import com.maandhaga.entity.enums.CouponType;

/**
 * Output of {@code PricingService} (PLAN section 5). All money is INR, scale 2.
 * <ul>
 *   <li>Lines that cannot be bought (variant missing, inactive, product not ACTIVE) have {@code purchasable=false},
 *       {@code lineTotal=0.00} and are NOT part of the subtotal.</li>
 *   <li>Lines that are only short of stock (OUT_OF_STOCK, INSUFFICIENT_STOCK) or above the per-item maximum
 *       (MAX_QUANTITY_EXCEEDED) are still priced and counted; they carry warnings and checkout must refuse them
 *       ({@code hasIssues}).</li>
 *   <li>{@code appliedCoupon} is null when no code was given. In lenient mode an unusable coupon is reported with
 *       {@code valid=false}, a reason code and a 0.00 discount; in strict mode the pricing call throws instead.</li>
 * </ul>
 */
public record PricingResult(
        List<Line> lines,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal shipping,
        BigDecimal codFee,
        BigDecimal taxIncluded,
        BigDecimal total,
        AppliedCoupon appliedCoupon,
        BigDecimal freeShippingThreshold,
        BigDecimal amountToFreeShipping,
        boolean hasIssues) {

    public record Line(
            Long variantId,
            Long productId,
            String productName,
            String productSlug,
            String sku,
            String sizeLabel,
            String colorName,
            BigDecimal unitPrice,
            BigDecimal mrp,
            int quantity,
            BigDecimal lineTotal,
            boolean purchasable,
            int availableQty,
            boolean lowStock,
            List<Warning> warnings) {
    }

    public record Warning(String code, String message) {
    }

    public record AppliedCoupon(
            Long couponId,
            String code,
            String description,
            CouponType type,
            BigDecimal value,
            BigDecimal discountAmount,
            boolean valid,
            String reasonCode,
            String reasonMessage) {
    }
}
