package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.repository.CouponUsageRepository;

/**
 * Real concurrency against PostgreSQL: many checkouts hit POST /checkout at the same moment, each in its own
 * committed transaction (so this class is deliberately not @Transactional).
 */
class CheckoutConcurrencyTest extends AbstractOrderTest {

    private static final int BUYERS = 6;

    @Autowired CouponUsageRepository couponUsageRepository;

    /** One HTTP outcome: status code plus the error code (or order number when it succeeded). */
    private record Outcome(int status, String code, String orderNumber) {
    }

    private List<Outcome> raceCheckouts(List<Shopper> shoppers, Map<Shopper, String> keys) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(shoppers.size());
        CountDownLatch ready = new CountDownLatch(shoppers.size());
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Outcome>> futures = new ArrayList<>();
        try {
            for (Shopper s : shoppers) {
                Callable<Outcome> task = () -> {
                    ready.countDown();
                    go.await();
                    MvcResult r = (keys == null || keys.get(s) == null
                            ? checkout(s.token(), s.addressId())
                            : checkoutWithKey(s.token(), s.addressId(), keys.get(s))).andReturn();
                    JsonNode body = objectMapper.readTree(r.getResponse().getContentAsString());
                    int status = r.getResponse().getStatus();
                    boolean ok = status == 200 || status == 201;
                    return new Outcome(status, ok ? null : body.get("error").get("code").asText(),
                            ok ? body.get("data").get("orderNumber").asText() : null);
                };
                futures.add(pool.submit(task));
            }
            assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            List<Outcome> outcomes = new ArrayList<>();
            for (Future<Outcome> f : futures) {
                outcomes.add(f.get(60, TimeUnit.SECONDS));
            }
            return outcomes;
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void whenSeveralCustomersBuyTheLastUnitExactlyOneOrderWins() throws Exception {
        ProductVariant variant = newVariant(1);
        List<Shopper> shoppers = new ArrayList<>();
        for (int i = 0; i < BUYERS; i++) {
            shoppers.add(shopperWithCart(variant, 1)); // each cart is valid on its own: 1 unit is in stock
        }

        List<Outcome> outcomes = raceCheckouts(shoppers, null);

        List<Outcome> created = outcomes.stream().filter(o -> o.status() == 201).toList();
        List<Outcome> rejected = outcomes.stream().filter(o -> o.status() != 201).toList();
        assertThat(created).hasSize(1);
        assertThat(rejected).hasSize(BUYERS - 1);
        assertThat(rejected).allSatisfy(o -> {
            assertThat(o.status()).as("%s", o).isEqualTo(422);
            assertThat(o.code()).isEqualTo("OUT_OF_STOCK");
        });
        assertThat(onHand(variant.getId())).isZero();            // never negative, never oversold
        assertThat(reserved(variant.getId())).isZero();
        long orders = shoppers.stream().mapToLong(s -> orderRepository.countByUserId(s.user().id())).sum();
        assertThat(orders).isEqualTo(1);
        // the losers keep their carts
        for (Shopper s : shoppers) {
            boolean won = orderRepository.countByUserId(s.user().id()) == 1;
            int cartItems = data(getAs(s.token(), "/api/v1/cart")).get("itemCount").asInt();
            assertThat(cartItems).isEqualTo(won ? 0 : 1);
        }
    }

    @Test
    void stockForSeveralUnitsIsSplitWithoutOverselling() throws Exception {
        ProductVariant variant = newVariant(3);
        List<Shopper> shoppers = new ArrayList<>();
        for (int i = 0; i < BUYERS; i++) {
            shoppers.add(shopperWithCart(variant, 1));
        }
        List<Outcome> outcomes = raceCheckouts(shoppers, null);
        assertThat(outcomes.stream().filter(o -> o.status() == 201).count()).isEqualTo(3);
        assertThat(outcomes.stream().filter(o -> o.status() == 422 && "OUT_OF_STOCK".equals(o.code())).count())
                .isEqualTo(BUYERS - 3);
        assertThat(onHand(variant.getId())).isZero();
    }

    @Test
    void aCouponWithOneUseLeftIsRedeemedByExactlyOneCheckout() throws Exception {
        ProductVariant variant = newVariant(50);
        Coupon coupon = newCoupon(CouponType.FIXED, "100", c -> c.setUsageLimit(1));
        List<Shopper> shoppers = new ArrayList<>();
        for (int i = 0; i < BUYERS; i++) {
            Shopper s = shopperWithCart(variant, 1);
            postAs(s.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            shoppers.add(s);
        }

        List<Outcome> outcomes = raceCheckouts(shoppers, null);

        assertThat(outcomes.stream().filter(o -> o.status() == 201).count()).isEqualTo(1);
        assertThat(outcomes.stream().filter(o -> o.status() != 201)).allSatisfy(o -> {
            assertThat(o.status()).as("%s", o).isEqualTo(422);
            assertThat(o.code()).isEqualTo("COUPON_LIMIT_REACHED");
        });
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isEqualTo(1);
        long usages = shoppers.stream()
                .mapToLong(s -> couponUsageRepository.countByCouponIdAndUserId(coupon.getId(), s.user().id())).sum();
        assertThat(usages).isEqualTo(1);
        assertThat(onHand(variant.getId())).isEqualTo(49); // the rejected checkouts rolled their stock back
    }

    @Test
    void aDoubleSubmitWithTheSameKeyCreatesOneOrder() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        String key = "dbl-" + random();
        List<Shopper> twice = List.of(shopper, shopper);
        // both threads use the same user and key; the user row lock serializes them
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<MvcResult>> futures = new ArrayList<>();
            for (Shopper s : twice) {
                futures.add(pool.submit(() -> {
                    go.await();
                    return checkoutWithKey(s.token(), s.addressId(), key).andReturn();
                }));
            }
            go.countDown();
            List<MvcResult> results = new ArrayList<>();
            for (Future<MvcResult> f : futures) {
                results.add(f.get(60, TimeUnit.SECONDS));
            }
            List<Integer> statuses = results.stream().map(r -> r.getResponse().getStatus()).sorted().toList();
            assertThat(statuses).containsExactly(200, 201);
            List<String> numbers = new ArrayList<>();
            for (MvcResult r : results) {
                numbers.add(objectMapper.readTree(r.getResponse().getContentAsString())
                        .get("data").get("orderNumber").asText());
            }
            assertThat(numbers.get(0)).isEqualTo(numbers.get(1));
        } finally {
            pool.shutdownNow();
        }
        assertThat(orderRepository.countByUserId(shopper.user().id())).isEqualTo(1);
        assertThat(onHand(variant.getId())).isEqualTo(4);
    }
}
