package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.service.CouponService;
import com.maandhaga.support.TestAuth.TestUser;

/**
 * Many threads redeem the same coupon at the same time, each in its own committed transaction (so this class is
 * deliberately NOT @Transactional). The usage limit must never be exceeded.
 */
class CouponConcurrencyTest extends AbstractCartTest {

    private static final int THREADS = 8;

    @Autowired CouponService couponService;
    @Autowired PlatformTransactionManager txManager;

    private Coupon coupon;
    private final List<Order> orders = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        if (coupon == null) {
            return;
        }
        for (Order o : orders) {
            couponUsageRepository.findByOrderId(o.getId()).ifPresent(couponUsageRepository::delete);
        }
        couponUsageRepository.flush();
        orderRepository.deleteAll(orders);
        couponRepository.deleteById(coupon.getId());
        orders.clear();
        coupon = null;
    }

    private int[] race(int usageLimit) throws Exception {
        coupon = newCoupon(CouponType.FIXED, "100", c -> c.setUsageLimit(usageLimit));
        List<TestUser> users = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            TestUser u = testAuth.newCustomer();
            users.add(u);
            orders.add(newOrder(u.id()));
        }
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        CountDownLatch ready = new CountDownLatch(THREADS);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            final int n = i;
            Callable<String> task = () -> {
                ready.countDown();
                go.await();
                try {
                    new TransactionTemplate(txManager).executeWithoutResult(status ->
                            couponService.redeem(coupon, users.get(n).id(), orders.get(n).getId(),
                                    new java.math.BigDecimal("100")));
                    return "OK";
                } catch (BusinessRuleException e) {
                    return e.getCode();
                }
            };
            results.add(pool.submit(task));
        }
        assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
        go.countDown();
        int ok = 0;
        int limitReached = 0;
        for (Future<String> f : results) {
            String r = f.get(60, TimeUnit.SECONDS);
            if ("OK".equals(r)) {
                ok++;
            } else if ("COUPON_LIMIT_REACHED".equals(r)) {
                limitReached++;
            } else {
                throw new AssertionError("unexpected outcome " + r);
            }
        }
        pool.shutdown();
        return new int[] {ok, limitReached};
    }

    @Test
    void usageLimitOneAllowsExactlyOneRedemption() throws Exception {
        int[] r = race(1);
        assertThat(r[0]).as("successful redemptions").isEqualTo(1);
        assertThat(r[1]).as("rejected with COUPON_LIMIT_REACHED").isEqualTo(THREADS - 1);
        Coupon reloaded = couponRepository.findById(coupon.getId()).orElseThrow();
        assertThat(reloaded.getUsedCount()).isEqualTo(1);
        assertThat(couponUsageRepository.countByCouponId(coupon.getId())).isEqualTo(1);
    }

    @Test
    void usageLimitThreeAllowsExactlyThree() throws Exception {
        int[] r = race(3);
        assertThat(r[0]).isEqualTo(3);
        assertThat(r[1]).isEqualTo(THREADS - 3);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isEqualTo(3);
        assertThat(couponUsageRepository.countByCouponId(coupon.getId())).isEqualTo(3);
    }

    /**
     * One customer fires several checkouts at once with a coupon that has a per-user limit of 1 and NO global limit.
     * Redemptions are serialized by the row lock that the conditional UPDATE (takeUse) takes on the coupon, and the
     * per-user count runs afterwards as a fresh statement (PostgreSQL READ COMMITTED), so exactly one wins. At
     * REPEATABLE READ PostgreSQL would raise a serialization error instead of over-redeeming, so the limit holds
     * at every isolation level.
     */
    @Test
    void perUserLimitOneAllowsExactlyOneRedemptionForTheSameUser() throws Exception {
        coupon = newCoupon(CouponType.FIXED, "100", c -> c.setPerUserLimit(1));
        TestUser user = testAuth.newCustomer();
        for (int i = 0; i < THREADS; i++) {
            orders.add(newOrder(user.id()));
        }
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        CountDownLatch ready = new CountDownLatch(THREADS);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            final int n = i;
            results.add(pool.submit(() -> {
                ready.countDown();
                go.await();
                try {
                    new TransactionTemplate(txManager).executeWithoutResult(status ->
                            couponService.redeem(coupon, user.id(), orders.get(n).getId(), new java.math.BigDecimal("100")));
                    return "OK";
                } catch (BusinessRuleException e) {
                    return e.getCode();
                }
            }));
        }
        assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
        go.countDown();
        int ok = 0;
        int userLimit = 0;
        for (Future<String> f : results) {
            String r = f.get(60, TimeUnit.SECONDS);
            if ("OK".equals(r)) {
                ok++;
            } else if ("COUPON_USER_LIMIT_REACHED".equals(r)) {
                userLimit++;
            } else {
                throw new AssertionError("unexpected outcome " + r);
            }
        }
        pool.shutdown();
        assertThat(ok).as("successful redemptions").isEqualTo(1);
        assertThat(userLimit).isEqualTo(THREADS - 1);
        assertThat(couponUsageRepository.countByCouponIdAndUserId(coupon.getId(), user.id())).isEqualTo(1);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount())
                .as("rejected attempts gave their use back").isEqualTo(1);
    }
}
