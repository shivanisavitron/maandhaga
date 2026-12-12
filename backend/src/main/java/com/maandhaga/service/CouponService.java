package com.maandhaga.service;

import java.math.BigDecimal;

import com.maandhaga.entity.Coupon;

/**
 * Customer-facing coupon rules: validation and redemption. Admin CRUD lives in {@link AdminCouponService}.
 * <p>Failures are {@code BusinessRuleException} (HTTP 422) with these codes: COUPON_NOT_FOUND, COUPON_INACTIVE,
 * COUPON_NOT_STARTED, COUPON_EXPIRED, COUPON_MIN_ORDER, COUPON_LIMIT_REACHED (global usage limit),
 * COUPON_USER_LIMIT_REACHED (per-user limit).
 */
public interface CouponService {

    /** Trims and upper-cases a code ({@code null} becomes an empty string). */
    static String normalizeCode(String code) {
        return code == null ? "" : code.trim().toUpperCase(java.util.Locale.ROOT);
    }

    /**
     * Checks that the coupon can be used by the user for an order whose merchandise subtotal (before discount)
     * is {@code subtotal}. Read-only: it does not take a use. {@code userId} may be null (per-user limit skipped).
     *
     * @return the coupon entity (detached from nothing: managed when called inside a transaction)
     */
    Coupon validate(String code, Long userId, BigDecimal subtotal);

    /**
     * Takes one use of the coupon for the order and records it in {@code coupon_usage}. Must run inside the
     * caller's (checkout) transaction: if anything later fails and the transaction rolls back, the use is given
     * back automatically. The global limit is enforced atomically by a conditional
     * {@code UPDATE coupons SET used_count = used_count + 1 WHERE ... used_count < usage_limit}, so the limit
     * can never be exceeded under concurrency. The persistence context is NOT cleared. The {@code usedCount} of an
     * already-loaded {@link Coupon} instance is not refreshed.
     *
     * @throws com.maandhaga.exception.BusinessRuleException COUPON_INACTIVE, COUPON_NOT_STARTED, COUPON_EXPIRED,
     *         COUPON_LIMIT_REACHED or COUPON_USER_LIMIT_REACHED
     */
    void redeem(Coupon coupon, long userId, long orderId, BigDecimal discount);

    /**
     * Gives the use back (order cancelled): deletes the usage row of the order and decrements used_count. No-op
     * when the order did not use a coupon. Joins the caller's transaction.
     */
    void release(long orderId);
}
