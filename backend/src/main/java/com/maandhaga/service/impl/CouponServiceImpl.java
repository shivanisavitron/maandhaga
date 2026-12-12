package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.CouponUsage;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.CouponUsageRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.CouponService;
import com.maandhaga.util.MoneyUtil;

@Service
public class CouponServiceImpl implements CouponService {

    private final CouponRepository couponRepository;
    private final CouponUsageRepository usageRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;

    public CouponServiceImpl(CouponRepository couponRepository, CouponUsageRepository usageRepository,
            UserRepository userRepository, OrderRepository orderRepository) {
        this.couponRepository = couponRepository;
        this.usageRepository = usageRepository;
        this.userRepository = userRepository;
        this.orderRepository = orderRepository;
    }

    /**
     * noRollbackFor: the cart view calls this leniently and swallows the rule violation, which must not mark the
     * surrounding (cart) transaction rollback-only.
     */
    @Override
    @Transactional(readOnly = true, noRollbackFor = BusinessRuleException.class)
    public Coupon validate(String code, Long userId, BigDecimal subtotal) {
        String normalized = CouponService.normalizeCode(code);
        if (normalized.isEmpty()) {
            throw new BusinessRuleException("COUPON_NOT_FOUND", "Enter a coupon code");
        }
        Coupon coupon = couponRepository.findByCodeIgnoreCase(normalized)
                .orElseThrow(() -> new BusinessRuleException("COUPON_NOT_FOUND", "This coupon code is not valid"));
        checkWindow(coupon);
        if (MoneyUtil.gt(coupon.getMinOrderAmount(), subtotal)) {
            throw new BusinessRuleException("COUPON_MIN_ORDER",
                    "Add items worth at least " + MoneyUtil.of(coupon.getMinOrderAmount()).toPlainString()
                            + " to use this coupon");
        }
        if (coupon.getUsageLimit() != null && coupon.getUsedCount() >= coupon.getUsageLimit()) {
            throw limitReached();
        }
        if (userId != null && coupon.getPerUserLimit() != null
                && usageRepository.countByCouponIdAndUserId(coupon.getId(), userId) >= coupon.getPerUserLimit()) {
            throw userLimitReached();
        }
        return coupon;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRED)
    public void redeem(Coupon coupon, long userId, long orderId, BigDecimal discount) {
        Long couponId = coupon.getId();
        // Re-check the time window and the flag on fresh data: the coupon may have been disabled since pricing.
        Coupon fresh = couponRepository.findById(couponId)
                .orElseThrow(() -> new BusinessRuleException("COUPON_NOT_FOUND", "This coupon code is not valid"));
        checkWindow(fresh);
        // Atomic global limit: only one of N concurrent callers gets the last use.
        if (couponRepository.takeUse(couponId) == 0) {
            throw limitReached();
        }
        // Per-user limit, checked after the increment. The conditional UPDATE above row-locks the coupon until this
        // transaction ends (even when there is no global limit), so concurrent redemptions of the same coupon are
        // serialized, and this count is a fresh statement that sees every committed predecessor (PostgreSQL READ
        // COMMITTED). Under REPEATABLE READ/SERIALIZABLE PostgreSQL fails the UPDATE with a serialization error
        // instead of letting a stale snapshot over-redeem, so the limit holds at every isolation level.
        // A failure gives the taken use back (the caller's transaction is rolled back by the exception anyway).
        if (fresh.getPerUserLimit() != null
                && usageRepository.countByCouponIdAndUserId(couponId, userId) >= fresh.getPerUserLimit()) {
            couponRepository.giveBackUse(couponId);
            throw userLimitReached();
        }
        CouponUsage usage = new CouponUsage();
        usage.setCoupon(couponRepository.getReferenceById(couponId));
        usage.setUser(userRepository.getReferenceById(userId));
        usage.setOrder(orderRepository.getReferenceById(orderId));
        usage.setDiscountAmount(MoneyUtil.of(discount));
        usageRepository.saveAndFlush(usage);
    }

    @Override
    @Transactional
    public void release(long orderId) {
        usageRepository.findByOrderId(orderId).ifPresent(usage -> {
            Long couponId = usage.getCoupon().getId();
            usageRepository.delete(usage);
            usageRepository.flush();
            couponRepository.giveBackUse(couponId);
        });
    }

    private static void checkWindow(Coupon coupon) {
        if (!coupon.isActive()) {
            throw new BusinessRuleException("COUPON_INACTIVE", "This coupon is not active");
        }
        Instant now = Instant.now();
        if (coupon.getStartsAt() != null && coupon.getStartsAt().isAfter(now)) {
            throw new BusinessRuleException("COUPON_NOT_STARTED", "This coupon is not valid yet");
        }
        if (coupon.getExpiresAt() != null && !coupon.getExpiresAt().isAfter(now)) {
            throw new BusinessRuleException("COUPON_EXPIRED", "This coupon has expired");
        }
    }

    private static BusinessRuleException limitReached() {
        return new BusinessRuleException("COUPON_LIMIT_REACHED", "This coupon has reached its usage limit");
    }

    private static BusinessRuleException userLimitReached() {
        return new BusinessRuleException("COUPON_USER_LIMIT_REACHED",
                "You have already used this coupon the maximum number of times");
    }
}
