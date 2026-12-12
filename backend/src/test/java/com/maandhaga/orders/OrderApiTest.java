package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.repository.CouponUsageRepository;
import com.maandhaga.support.TestAuth.TestUser;

/** The customer's own order endpoints: list, detail, tracking, cancel, and isolation between users. */
class OrderApiTest extends AbstractOrderTest {

    @Autowired CouponUsageRepository couponUsageRepository;

    private String number(JsonNode order) {
        return order.get("orderNumber").asText();
    }

    private Long id(JsonNode order) {
        return order.get("id").asLong();
    }

    private String adminToken;

    private String admin() {
        if (adminToken == null) {
            adminToken = testAuth.adminToken();
        }
        return adminToken;
    }

    private long movements(Long variantId, String type, String reference) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM inventory_movements WHERE variant_id = :v AND type = :t "
                + "AND reference = :r", new org.springframework.jdbc.core.namedparam.MapSqlParameterSource()
                .addValue("v", variantId).addValue("t", type).addValue("r", reference), Long.class);
        return n == null ? 0 : n;
    }

    // ---- reading ------------------------------------------------------------------------------------------

    @Test
    void anonymousCannotReadOrders() throws Exception {
        mvc.perform(get("/api/v1/orders")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/orders/MD-20260101-12345")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/orders/MD-20260101-12345/tracking")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/orders/MD-20260101-12345/cancel")).andExpect(status().isUnauthorized());
    }

    @Test
    void listShowsOnlyMyOrdersNewestFirstAndIsPaged() throws Exception {
        ProductVariant variant = newVariant(10);
        Shopper me = shopperWithCart(variant, 1);
        JsonNode first = placeOrder(me);
        addToCart(me.token(), variant.getId(), 2);
        JsonNode second = placeOrder(me);
        Shopper other = shopperWithCart(variant, 1);
        JsonNode othersOrder = placeOrder(other);

        JsonNode page = data(getAs(me.token(), "/api/v1/orders").andExpect(status().isOk()));
        assertThat(page.get("totalItems").asLong()).isEqualTo(2);
        assertThat(page.get("items")).hasSize(2);
        assertThat(page.get("items").get(0).get("orderNumber").asText()).isEqualTo(number(second));
        assertThat(page.get("items").get(1).get("orderNumber").asText()).isEqualTo(number(first));
        assertThat(page.get("items").get(0).get("itemCount").asInt()).isEqualTo(2);
        assertThat(page.get("items").get(0).get("preview")).hasSize(1);
        Set<String> numbers = new HashSet<>();
        page.get("items").forEach(i -> numbers.add(i.get("orderNumber").asText()));
        assertThat(numbers).doesNotContain(number(othersOrder));

        JsonNode paged = data(getAs(me.token(), "/api/v1/orders?page=1&size=1").andExpect(status().isOk()));
        assertThat(paged.get("items")).hasSize(1);
        assertThat(paged.get("items").get(0).get("orderNumber").asText()).isEqualTo(number(first));
        assertThat(paged.get("totalPages").asInt()).isEqualTo(2);
        assertThat(paged.get("page").asInt()).isEqualTo(1);
    }

    @Test
    void aCustomerCannotReadAnotherCustomersOrder() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper owner = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(owner);
        TestUser intruder = newCustomer();

        getAs(owner.token(), "/api/v1/orders/" + number(order)).andExpect(status().isOk());
        getAs(intruder.token(), "/api/v1/orders/" + number(order)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("ORDER_NOT_FOUND"));
        getAs(intruder.token(), "/api/v1/orders/" + number(order) + "/tracking").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("ORDER_NOT_FOUND"));
        getAs(owner.token(), "/api/v1/orders/MD-19990101-00000").andExpect(status().isNotFound());
    }

    @Test
    void trackingShowsTheTimelineAndNoInternalIds() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        JsonNode order = placeOrder(shopper);
        postAs(admin(), "/api/v1/admin/orders/" + id(order) + "/confirm-cod", Map.of("note", "Thanks for ordering"))
                .andExpect(status().isOk());

        JsonNode tracking = data(getAs(shopper.token(), "/api/v1/orders/" + number(order) + "/tracking")
                .andExpect(status().isOk()));
        assertThat(tracking.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(tracking.get("history")).hasSize(2);
        assertThat(tracking.get("history").get(1).get("fromStatus").asText()).isEqualTo("PLACED");
        assertThat(tracking.get("history").get(1).get("toStatus").asText()).isEqualTo("CONFIRMED");
        assertThat(tracking.get("history").get(1).get("note").asText()).isEqualTo("Thanks for ordering");
        assertThat(tracking.get("history").get(1).has("actorUserId")).isFalse();
        assertThat(tracking.has("shipment")).isFalse();
    }

    // ---- cancellation -------------------------------------------------------------------------------------

    @Test
    void cancellingRestocksInventoryAndReversesTheCoupon() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 2);
        Coupon coupon = newCoupon(CouponType.FIXED, "100", c -> c.setUsageLimit(10));
        postAs(shopper.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());
        JsonNode order = placeOrder(shopper);
        assertThat(onHand(variant.getId())).isEqualTo(3);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isEqualTo(1);

        JsonNode cancelled = data(postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel",
                Map.of("reason", "Ordered by mistake")).andExpect(status().isOk()));

        assertThat(cancelled.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(cancelled.get("cancelReason").asText()).isEqualTo("Ordered by mistake");
        assertThat(cancelled.has("cancelledAt")).isTrue();
        assertThat(cancelled.get("canCancel").asBoolean()).isFalse();
        assertThat(onHand(variant.getId())).isEqualTo(5);                       // stock back on the shelf
        assertThat(movements(variant.getId(), "RESTOCK", number(order))).isEqualTo(1);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isZero();
        assertThat(couponUsageRepository.findByOrderId(id(order))).isEmpty();   // the use is given back

        JsonNode tracking = data(getAs(shopper.token(), "/api/v1/orders/" + number(order) + "/tracking"));
        assertThat(tracking.get("history")).hasSize(2);
        assertThat(tracking.get("history").get(1).get("toStatus").asText()).isEqualTo("CANCELLED");

        // cancelling again is refused and does not restock a second time
        postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel", Map.of())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANCELLATION_NOT_ALLOWED"));
        assertThat(onHand(variant.getId())).isEqualTo(5);

        // the freed coupon use can be taken again
        Shopper next = shopperWithCart(variant, 1);
        postAs(next.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());
        placeOrder(next);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isEqualTo(1);
    }

    @Test
    void twoConcurrentCancellationsRestockExactlyOnce() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 2);
        JsonNode order = placeOrder(shopper);
        assertThat(onHand(variant.getId())).isEqualTo(3);

        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
        try {
            java.util.List<java.util.concurrent.Future<Integer>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < 2; i++) {
                futures.add(pool.submit(() -> {
                    go.await();
                    return postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel", Map.of())
                            .andReturn().getResponse().getStatus();
                }));
            }
            go.countDown();
            java.util.List<Integer> statuses = new java.util.ArrayList<>();
            for (java.util.concurrent.Future<Integer> f : futures) {
                statuses.add(f.get(60, java.util.concurrent.TimeUnit.SECONDS));
            }
            assertThat(statuses.stream().filter(s -> s == 200).count()).isEqualTo(1);
            assertThat(statuses).allMatch(s -> s == 200 || s == 409 || s == 422);
        } finally {
            pool.shutdownNow();
        }
        assertThat(onHand(variant.getId())).isEqualTo(5);                    // restocked once, not twice
        assertThat(movements(variant.getId(), "RESTOCK", number(order))).isEqualTo(1);
        assertThat(data(getAs(shopper.token(), "/api/v1/orders/" + number(order))).get("status").asText())
                .isEqualTo("CANCELLED");
    }

    @Test
    void cancelWithoutABodyUsesADefaultReason() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        JsonNode order = placeOrder(shopper);
        JsonNode cancelled = data(postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel", null)
                .andExpect(status().isOk()));
        assertThat(cancelled.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(cancelled.get("cancelReason").asText()).isEqualTo("Cancelled by the customer");
    }

    @Test
    void aCustomerCannotCancelAnotherCustomersOrder() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper owner = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(owner);
        TestUser intruder = newCustomer();

        postAs(intruder.token(), "/api/v1/orders/" + number(order) + "/cancel", Map.of())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("ORDER_NOT_FOUND"));

        JsonNode still = data(getAs(owner.token(), "/api/v1/orders/" + number(order)));
        assertThat(still.get("status").asText()).isEqualTo("PLACED");
        assertThat(onHand(variant.getId())).isEqualTo(4);
    }

    @Test
    void customerCancellationFollowsTheConfiguredWindow() throws Exception {
        ProductVariant variant = newVariant(10);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);
        Long orderId = id(order);
        postAs(admin(), "/api/v1/admin/orders/" + orderId + "/confirm-cod", Map.of()).andExpect(status().isOk());
        patchAs(admin(), "/api/v1/admin/orders/" + orderId + "/status", Map.of("status", "PROCESSING"))
                .andExpect(status().isOk());

        // default window (until PROCESSING): still cancellable
        assertThat(data(getAs(shopper.token(), "/api/v1/orders/" + number(order))).get("canCancel").asBoolean())
                .isTrue();

        // narrow the window to CONFIRMED: PROCESSING is now too late for the customer ...
        withSetting("cancellation.customerAllowedUntil", "CONFIRMED", () -> {
            assertThat(data(getAs(shopper.token(), "/api/v1/orders/" + number(order))).get("canCancel").asBoolean())
                    .isFalse();
            postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel", Map.of())
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("CANCELLATION_NOT_ALLOWED"));
        });
        assertThat(onHand(variant.getId())).isEqualTo(9);

        // ... while an admin may still cancel it
        postAs(admin(), "/api/v1/admin/orders/" + orderId + "/cancel", Map.of("reason", "Customer called"))
                .andExpect(status().isOk());
        assertThat(onHand(variant.getId())).isEqualTo(10);
    }

    @Test
    void aShippedOrderCanNoLongerBeCancelledByTheCustomer() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);
        Long orderId = id(order);
        postAs(admin(), "/api/v1/admin/orders/" + orderId + "/confirm-cod", Map.of()).andExpect(status().isOk());
        patchAs(admin(), "/api/v1/admin/orders/" + orderId + "/status", Map.of("status", "PROCESSING"))
                .andExpect(status().isOk());
        postAs(admin(), "/api/v1/admin/orders/" + orderId + "/shipment",
                Map.of("courier", "BlueDart", "trackingNumber", "BD123", "trackingUrl", "https://track.example/BD123"))
                .andExpect(status().isOk());

        postAs(shopper.token(), "/api/v1/orders/" + number(order) + "/cancel", Map.of())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANCELLATION_NOT_ALLOWED"));
        assertThat(onHand(variant.getId())).isEqualTo(4);

        JsonNode detail = data(getAs(shopper.token(), "/api/v1/orders/" + number(order)));
        assertThat(detail.get("status").asText()).isEqualTo("SHIPPED");
        assertThat(detail.get("shipment").get("courier").asText()).isEqualTo("BlueDart");
        assertThat(detail.get("shipment").get("trackingUrl").asText()).isEqualTo("https://track.example/BD123");
        JsonNode tracking = data(getAs(shopper.token(), "/api/v1/orders/" + number(order) + "/tracking"));
        assertThat(tracking.get("shipment").get("trackingNumber").asText()).isEqualTo("BD123");
        assertThat(new BigDecimal(detail.get("total").asText())).isEqualByComparingTo(TOTAL_FOR_1000_COD);
    }
}
