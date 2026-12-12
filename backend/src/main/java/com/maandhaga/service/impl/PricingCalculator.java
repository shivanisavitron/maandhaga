package com.maandhaga.service.impl;

import java.math.BigDecimal;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.util.MoneyUtil;

/**
 * The pure arithmetic of PLAN section 5 (no Spring, no database), so it can be tested table-driven.
 * {@link PricingServiceImpl} resolves lines and the coupon, then delegates here. All results are INR scale 2.
 */
public final class PricingCalculator {

    private PricingCalculator() {
    }

    /** Settings snapshot used for one calculation. */
    public record Rates(
            BigDecimal freeShippingThreshold,
            BigDecimal flatShippingRate,
            BigDecimal codFee,
            boolean taxPricesInclusive,
            BigDecimal gstRatePercent) {
    }

    public record Totals(
            BigDecimal subtotal,
            BigDecimal discount,
            BigDecimal discounted,
            BigDecimal shipping,
            BigDecimal codFee,
            BigDecimal taxIncluded,
            BigDecimal total,
            BigDecimal amountToFreeShipping) {
    }

    /**
     * Coupon discount for a merchandise subtotal: PERCENT is {@code subtotal * value / 100} capped by
     * {@code maxDiscount} (when present); FIXED is {@code min(value, subtotal)}. Never negative, never above the
     * subtotal. Eligibility (dates, limits, minimum order) is NOT checked here.
     */
    public static BigDecimal couponDiscount(CouponType type, BigDecimal value, BigDecimal maxDiscount,
            BigDecimal subtotal) {
        BigDecimal base = MoneyUtil.nonNegative(subtotal);
        BigDecimal discount;
        if (type == CouponType.PERCENT) {
            discount = MoneyUtil.percentOf(base, value);
            if (maxDiscount != null) {
                discount = MoneyUtil.min(discount, maxDiscount);
            }
        } else if (type == CouponType.FIXED) {
            discount = MoneyUtil.min(value, base);
        } else {
            discount = MoneyUtil.ZERO;
        }
        return MoneyUtil.min(MoneyUtil.nonNegative(discount), base);
    }

    /**
     * @param subtotal  sum of the counted line totals
     * @param hasItems  false for an empty cart: shipping and COD fee are then 0
     * @param coupon    an already validated coupon, or null
     * @param method    payment method; null (cart view, no method chosen yet) adds no COD fee
     */
    public static Totals compute(BigDecimal subtotal, boolean hasItems, Coupon coupon, PaymentMethod method,
            Rates rates) {
        BigDecimal sub = MoneyUtil.nonNegative(subtotal);
        if (!hasItems) {
            return new Totals(sub, MoneyUtil.ZERO, sub, MoneyUtil.ZERO, MoneyUtil.ZERO, MoneyUtil.ZERO,
                    sub, MoneyUtil.ZERO);
        }
        BigDecimal discount = coupon == null ? MoneyUtil.ZERO
                : couponDiscount(coupon.getType(), coupon.getDiscountValue(), coupon.getMaxDiscount(), sub);
        BigDecimal discounted = MoneyUtil.subtract(sub, discount);
        boolean freeShipping = MoneyUtil.gte(discounted, rates.freeShippingThreshold());
        BigDecimal shipping = freeShipping ? MoneyUtil.ZERO : MoneyUtil.of(rates.flatShippingRate());
        BigDecimal codFee = method == PaymentMethod.COD ? MoneyUtil.of(rates.codFee()) : MoneyUtil.ZERO;
        BigDecimal tax = rates.taxPricesInclusive()
                ? MoneyUtil.taxIncluded(discounted, rates.gstRatePercent()) : MoneyUtil.ZERO;
        BigDecimal total = MoneyUtil.add(discounted, shipping, codFee);
        BigDecimal toFree = freeShipping ? MoneyUtil.ZERO
                : MoneyUtil.nonNegative(MoneyUtil.subtract(rates.freeShippingThreshold(), discounted));
        return new Totals(sub, discount, discounted, shipping, codFee, tax, total, toFree);
    }
}
