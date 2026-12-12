package com.maandhaga.returns;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.ProductVariant;

/**
 * Real concurrency against PostgreSQL: every request commits in its own transaction (so this class is deliberately
 * not @Transactional). Losers may see 409 (a duplicate, or an optimistic-lock race that is retried by the client)
 * or 422 (cap exceeded); what must hold is the final state, which each test asserts on the database.
 */
class ReturnRefundConcurrencyTest extends AbstractReturnTest {

    private record Outcome(int status, String code) {
    }

    private List<Outcome> race(int threads, java.util.function.IntFunction<MockHttpServletRequestBuilder> request,
            java.util.function.IntFunction<String> token, java.util.function.IntFunction<Object> body) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Outcome>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                final int n = i;
                Callable<Outcome> task = () -> {
                    ready.countDown();
                    go.await();
                    MvcResult r = send(request.apply(n), token.apply(n), body.apply(n)).andReturn();
                    int status = r.getResponse().getStatus();
                    String code = null;
                    if (status >= 400) {
                        JsonNode json = objectMapper.readTree(r.getResponse().getContentAsString());
                        code = json.get("error").get("code").asText();
                    }
                    return new Outcome(status, code);
                };
                futures.add(pool.submit(task));
            }
            assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            List<Outcome> out = new ArrayList<>();
            for (Future<Outcome> f : futures) {
                out.add(f.get(90, TimeUnit.SECONDS));
            }
            return out;
        } finally {
            pool.shutdownNow();
        }
    }

    private long count(List<Outcome> outcomes, int status) {
        return outcomes.stream().filter(o -> o.status() == status).count();
    }

    @Test
    void severalCustomerSubmitsOfTheSameLineCreateExactlyOneRequest() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        String url = "/api/v1/orders/" + d.number() + "/returns";

        List<Outcome> outcomes = race(6, i -> post(url), i -> d.token(), i -> returnBody(d.itemId(), 1));

        assertThat(count(outcomes, 201)).isEqualTo(1);
        assertThat(outcomes.stream().filter(o -> o.status() != 201)).allSatisfy(o -> {
            assertThat(o.status()).as("%s", o).isEqualTo(409);
            assertThat(o.code()).isIn("RETURN_ALREADY_OPEN", "CONCURRENT_UPDATE");
        });
        Integer rows = jdbc.getJdbcTemplate().queryForObject("SELECT count(*) FROM returns WHERE order_id = ?",
                Integer.class, d.id());
        assertThat(rows).isEqualTo(1);
        assertThat(orderStatus(d.id())).isEqualTo("RETURN_REQUESTED");
    }

    @Test
    void theSameReturnIsRefundedOnceWhenAdminsRace() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        long returnId = requestReturn(d, d.itemId(), 1).get("id").asLong();
        receive(returnId, false);
        String admin = admin();

        List<Outcome> outcomes = race(6, i -> post(ADMIN_REFUNDS), i -> admin,
                i -> Map.of("returnId", returnId, "amount", new BigDecimal("300.00")));

        assertThat(count(outcomes, 201)).isEqualTo(1);
        assertThat(outcomes.stream().filter(o -> o.status() != 201)).allSatisfy(o -> {
            assertThat(o.status()).as("%s", o).isEqualTo(409);
            assertThat(o.code()).isIn("REFUND_ALREADY_EXISTS", "CONCURRENT_UPDATE");
        });
        Integer active = jdbc.getJdbcTemplate().queryForObject(
                "SELECT count(*) FROM refunds WHERE return_id = ? AND status <> 'FAILED'", Integer.class, returnId);
        assertThat(active).isEqualTo(1);
        assertThat(paymentStatus(d.id())).isEqualTo("REFUND_PENDING");
    }

    @Test
    void racingRefundsCanNeverAddUpToMoreThanWasPaid() throws Exception {
        ProductVariant a = newVariant(10);
        ProductVariant b = newVariant(10);
        Shopper shopper = shopperWithCart(a, 1);
        addToCart(shopper.user().token(), b.getId(), 1);
        Delivered d = deliver(shopper);
        BigDecimal paid = new BigDecimal(d.order().get("total").asText());
        assertThat(paid).isEqualByComparingTo("2049.00"); // 2 x 1000, free shipping, COD fee 49
        long first = requestReturn(d, d.itemIds().get(0), 1).get("id").asLong();
        long second = requestReturn(d, d.itemIds().get(1), 1).get("id").asLong();
        receive(first, false);
        receive(second, false);
        String admin = admin();
        long[] returns = {first, second};

        // 4 racing refunds of 1500 on two returns of the same payment (3000 > 2049): at most one can win
        List<Outcome> outcomes = race(4, i -> post(ADMIN_REFUNDS), i -> admin,
                i -> Map.of("returnId", returns[i % 2], "amount", new BigDecimal("1500.00")));

        assertThat(count(outcomes, 201)).isEqualTo(1);
        assertThat(outcomes.stream().filter(o -> o.status() != 201)).allSatisfy(o ->
                assertThat(o.code()).isIn("REFUND_EXCEEDS_PAYMENT", "REFUND_ALREADY_EXISTS", "CONCURRENT_UPDATE"));
        BigDecimal committed = jdbc.getJdbcTemplate().queryForObject(
                "SELECT coalesce(sum(r.amount), 0) FROM refunds r JOIN payments p ON p.id = r.payment_id "
                        + "WHERE p.order_id = ? AND r.status <> 'FAILED'", BigDecimal.class, d.id());
        assertThat(committed).isEqualByComparingTo("1500.00");
        assertThat(committed).isLessThanOrEqualTo(paid);

        // what is left (549.00) can still be refunded, and not a paisa more
        Long winner = jdbc.getJdbcTemplate().queryForObject(
                "SELECT return_id FROM refunds WHERE return_id IN (?, ?) AND status <> 'FAILED'", Long.class, first, second);
        long other = winner == first ? second : first;
        postAs(admin, ADMIN_REFUNDS, Map.of("returnId", other, "amount", new BigDecimal("549.01")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnprocessableEntity());
        postAs(admin, ADMIN_REFUNDS, Map.of("returnId", other, "amount", new BigDecimal("549.00")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated());
    }

    @Test
    void racingReceiptsRestockOnlyOnce() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1); // stock 9
        long returnId = requestReturn(d, d.itemId(), 1).get("id").asLong();
        adminAct(returnId, "APPROVE", null, null);
        adminAct(returnId, "MARK_PICKED_UP", null, null);
        String admin = admin();

        List<Outcome> outcomes = race(5, i -> patch(ADMIN_RETURNS + "/" + returnId), i -> admin,
                i -> Map.of("action", "MARK_RECEIVED", "restock", true));

        assertThat(count(outcomes, 200)).isEqualTo(1);
        assertThat(outcomes.stream().filter(o -> o.status() != 200)).allSatisfy(o -> {
            assertThat(o.status()).as("%s", o).isIn(409, 422);
            assertThat(o.code()).isIn("INVALID_RETURN_TRANSITION", "CONCURRENT_UPDATE");
        });
        assertThat(onHand(variant.getId())).isEqualTo(10);
        assertThat(orderStatus(d.id())).isEqualTo("RETURNED");
    }
}
