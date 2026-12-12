package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.service.CouponService;
import com.maandhaga.support.TestAuth.TestUser;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/** CouponService validation rules, redemption bookkeeping and release (rolled back after each test). */
@Transactional
class CouponServiceTest extends AbstractCartTest {

    @Autowired CouponService couponService;
    @PersistenceContext EntityManager em;

    private static BigDecimal money(String v) {
        return new BigDecimal(v);
    }

    private String codeOf(Coupon c) {
        return c.getCode();
    }

    private void assertCode(Runnable call, String expectedCode) {
        assertThatThrownBy(call::run).isInstanceOf(BusinessRuleException.class)
                .extracting(e -> ((BusinessRuleException) e).getCode()).isEqualTo(expectedCode);
    }

    private int usedCount(Long couponId) {
        em.flush();
        em.clear();
        return couponRepository.findById(couponId).orElseThrow().getUsedCount();
    }

    @Test
    void validateAcceptsAUsableCouponCaseInsensitively() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.PERCENT, "10", null);
        Coupon found = couponService.validate("  " + c.getCode().toLowerCase() + " ", user.id(), money("500"));
        assertThat(found.getId()).isEqualTo(c.getId());
    }

    @Test
    void validateReportsEachFailureWithItsOwnCode() {
        TestUser user = testAuth.newCustomer();
        assertCode(() -> couponService.validate("NOPE" + random(), user.id(), money("500")), "COUPON_NOT_FOUND");
        assertCode(() -> couponService.validate("   ", user.id(), money("500")), "COUPON_NOT_FOUND");

        Coupon inactive = newCoupon(CouponType.FIXED, "50", c -> c.setActive(false));
        assertCode(() -> couponService.validate(codeOf(inactive), user.id(), money("500")), "COUPON_INACTIVE");

        Coupon future = newCoupon(CouponType.FIXED, "50", c -> c.setStartsAt(Instant.now().plus(1, ChronoUnit.DAYS)));
        assertCode(() -> couponService.validate(codeOf(future), user.id(), money("500")), "COUPON_NOT_STARTED");

        Coupon expired = newCoupon(CouponType.FIXED, "50", c -> {
            c.setStartsAt(Instant.now().minus(10, ChronoUnit.DAYS));
            c.setExpiresAt(Instant.now().minus(1, ChronoUnit.HOURS));
        });
        assertCode(() -> couponService.validate(codeOf(expired), user.id(), money("500")), "COUPON_EXPIRED");

        Coupon minOrder = newCoupon(CouponType.FIXED, "50", c -> c.setMinOrderAmount(money("1000")));
        assertCode(() -> couponService.validate(codeOf(minOrder), user.id(), money("999.99")), "COUPON_MIN_ORDER");
        assertThat(couponService.validate(codeOf(minOrder), user.id(), money("1000.00"))).isNotNull();

        Coupon exhausted = newCoupon(CouponType.FIXED, "50", c -> {
            c.setUsageLimit(2);
            c.setUsedCount(2);
        });
        assertCode(() -> couponService.validate(codeOf(exhausted), user.id(), money("500")), "COUPON_LIMIT_REACHED");
    }

    @Test
    void redeemRecordsUsageAndBumpsUsedCount() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.FIXED, "100", cc -> cc.setUsageLimit(5));
        var order = newOrder(user.id());

        couponService.redeem(c, user.id(), order.getId(), money("100"));

        assertThat(usedCount(c.getId())).isEqualTo(1);
        var usage = couponUsageRepository.findByOrderId(order.getId()).orElseThrow();
        assertThat(usage.getDiscountAmount()).isEqualByComparingTo("100.00");
        assertThat(usage.getUser().getId()).isEqualTo(user.id());
        assertThat(couponUsageRepository.countByCouponIdAndUserId(c.getId(), user.id())).isEqualTo(1);
    }

    @Test
    void redeemRefusesWhenTheGlobalLimitIsExhausted() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.FIXED, "100", cc -> {
            cc.setUsageLimit(1);
            cc.setUsedCount(1);
        });
        var order = newOrder(user.id());
        assertCode(() -> couponService.redeem(c, user.id(), order.getId(), money("100")), "COUPON_LIMIT_REACHED");
        assertThat(usedCount(c.getId())).isEqualTo(1);
        assertThat(couponUsageRepository.findByOrderId(order.getId())).isEmpty();
    }

    @Test
    void redeemEnforcesThePerUserLimitAndGivesTheUseBack() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.FIXED, "100", cc -> {
            cc.setPerUserLimit(1);
            cc.setUsageLimit(10);
        });
        var first = newOrder(user.id());
        var second = newOrder(user.id());

        couponService.redeem(c, user.id(), first.getId(), money("100"));
        assertCode(() -> couponService.validate(c.getCode(), user.id(), money("500")), "COUPON_USER_LIMIT_REACHED");
        assertCode(() -> couponService.redeem(c, user.id(), second.getId(), money("100")),
                "COUPON_USER_LIMIT_REACHED");

        assertThat(usedCount(c.getId())).as("rejected redeem must not keep its increment").isEqualTo(1);
        // another customer is unaffected
        TestUser other = testAuth.newCustomer();
        var otherOrder = newOrder(other.id());
        couponService.redeem(c, other.id(), otherOrder.getId(), money("100"));
        assertThat(usedCount(c.getId())).isEqualTo(2);
    }

    @Test
    void redeemRefusesADisabledOrExpiredCoupon() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.FIXED, "100", null);
        var order = newOrder(user.id());
        c.setActive(false);
        couponRepository.saveAndFlush(c);
        assertCode(() -> couponService.redeem(c, user.id(), order.getId(), money("100")), "COUPON_INACTIVE");
        assertThat(usedCount(c.getId())).isZero();
    }

    @Test
    void releaseGivesTheUseBackAndIsANoOpWithoutUsage() {
        TestUser user = testAuth.newCustomer();
        Coupon c = newCoupon(CouponType.FIXED, "100", cc -> cc.setUsageLimit(1));
        var order = newOrder(user.id());
        couponService.redeem(c, user.id(), order.getId(), money("100"));
        assertThat(usedCount(c.getId())).isEqualTo(1);

        couponService.release(order.getId());

        assertThat(usedCount(c.getId())).isZero();
        assertThat(couponUsageRepository.findByOrderId(order.getId())).isEmpty();
        // usable again
        var again = newOrder(user.id());
        couponService.redeem(c, user.id(), again.getId(), money("100"));
        assertThat(usedCount(c.getId())).isEqualTo(1);

        couponService.release(newOrder(user.id()).getId()); // order without coupon: nothing happens
        assertThat(usedCount(c.getId())).isEqualTo(1);
    }
}
