package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.PricingLine;
import com.maandhaga.dto.response.PricingResult;
import com.maandhaga.entity.enums.PaymentMethod;

/**
 * The single authoritative implementation of the pricing algorithm (PLAN section 5), used by the cart, the
 * checkout quote and checkout itself. Prices always come from the database (variant price override, else product
 * sale price); the client only supplies variant ids and quantities.
 * <p>Duplicate variant ids in {@code lines} are merged (quantities added). A quantity below 1 is a
 * {@code BadRequestException(INVALID_QUANTITY)}. Runs in the caller's transaction when there is one.
 */
public interface PricingService {

    /**
     * Strict mode (checkout, quote, applying a coupon): an unusable coupon code throws the coupon's
     * {@code BusinessRuleException} (COUPON_NOT_FOUND, COUPON_EXPIRED, COUPON_MIN_ORDER, ...).
     *
     * @param couponCode    optional, blank means none
     * @param userId        for the per-user coupon limit; may be null
     * @param paymentMethod COD adds the COD fee; null (no method chosen yet) adds none
     */
    PricingResult price(List<PricingLine> lines, String couponCode, Long userId, PaymentMethod paymentMethod);

    /**
     * Lenient mode (cart view): never fails because of the coupon; an unusable coupon is reported in
     * {@code appliedCoupon} with {@code valid=false}, its reason, and no discount.
     */
    PricingResult priceLenient(List<PricingLine> lines, String couponCode, Long userId, PaymentMethod paymentMethod);
}
