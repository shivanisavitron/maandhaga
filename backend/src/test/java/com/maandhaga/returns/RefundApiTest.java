package com.maandhaga.returns;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.support.TestAuth.TestUser;

class RefundApiTest extends AbstractReturnTest {

    private JsonNode createRefund(Map<String, Object> body) throws Exception {
        return data(postAs(admin(), ADMIN_REFUNDS, body).andExpect(status().isCreated()));
    }

    private JsonNode errorOf(Map<String, Object> body, int expectedStatus) throws Exception {
        return error(postAs(admin(), ADMIN_REFUNDS, body).andExpect(status().is(expectedStatus)));
    }

    private JsonNode patchRefund(long id, String status, String note, String providerRefundId) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("status", status);
        if (note != null) {
            body.put("note", note);
        }
        if (providerRefundId != null) {
            body.put("providerRefundId", providerRefundId);
        }
        return data(patchAs(admin(), ADMIN_REFUNDS + "/" + id, body).andExpect(status().isOk()));
    }

    private void walkToRefunded(long refundId) throws Exception {
        patchRefund(refundId, "APPROVED", null, null);
        patchRefund(refundId, "PROCESSING", null, null);
        patchRefund(refundId, "REFUNDED", "Paid by bank transfer", null);
    }

    /** A delivered one-line order whose return was received; returns {delivered, returnId}. */
    private record ReceivedReturn(Delivered order, long returnId) {
    }

    private ReceivedReturn receivedReturn(int stock) throws Exception {
        ProductVariant variant = newVariant(stock);
        Delivered d = deliveredOrder(variant, 1);
        long returnId = requestReturn(d, d.itemId(), 1).get("id").asLong();
        receive(returnId, true);
        return new ReceivedReturn(d, returnId);
    }

    // ---- the happy path ---------------------------------------------------------------------------------------

    @Test
    void fullHappyPathReturnReceivedRefundRefundedAndOrderRefunded() throws Exception {
        ProductVariant variant = newVariant(5);
        Delivered d = deliveredOrder(variant, 1);
        assertThat(onHand(variant.getId())).isEqualTo(4);
        assertThat(orderPaymentStatus(d.id())).isEqualTo("COD_COLLECTED");

        long returnId = requestReturn(d, d.itemId(), 1).get("id").asLong();
        receive(returnId, true);
        assertThat(onHand(variant.getId())).isEqualTo(5);
        assertThat(orderStatus(d.id())).isEqualTo("RETURNED");

        // refund the whole payment explicitly (item 1000 + shipping 99 + COD fee 49)
        BigDecimal total = new BigDecimal(d.order().get("total").asText());
        assertThat(total).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        JsonNode refund = createRefund(Map.of("returnId", returnId, "amount", total, "reason", "Return received"));
        long refundId = refund.get("id").asLong();
        assertThat(refund.get("status").asText()).isEqualTo("REQUESTED");
        assertThat(refund.get("offline").asBoolean()).isTrue();
        assertThat(refund.has("providerRefundId")).isFalse();
        assertThat(refund.get("actorUserId").asLong()).isEqualTo(adminUser().id());
        assertThat(refund.get("allowedStatuses")).extracting(JsonNode::asText).containsExactly("APPROVED", "FAILED");
        assertThat(paymentStatus(d.id())).isEqualTo("REFUND_PENDING");
        assertThat(orderPaymentStatus(d.id())).isEqualTo("REFUND_PENDING");

        patchRefund(refundId, "APPROVED", null, null);
        patchRefund(refundId, "PROCESSING", null, null);
        assertThat(orderStatus(d.id())).isEqualTo("RETURNED");
        JsonNode done = patchRefund(refundId, "REFUNDED", "Paid out in cash at pickup", null);
        assertThat(done.get("status").asText()).isEqualTo("REFUNDED");
        assertThat(done.has("processedAt")).isTrue();
        assertThat(done.has("providerRefundId")).isFalse();
        assertThat(done.get("refundableRemaining").decimalValue()).isEqualByComparingTo("0");

        assertThat(paymentStatus(d.id())).isEqualTo("REFUNDED");
        assertThat(orderPaymentStatus(d.id())).isEqualTo("REFUNDED");
        assertThat(orderStatus(d.id())).isEqualTo("REFUNDED");
        assertThat(jdbc.getJdbcTemplate().queryForList(
                "SELECT to_status FROM order_status_history WHERE order_id = ?", String.class, d.id()))
                .contains("RETURN_REQUESTED", "RETURNED", "REFUNDED");

        // the customer sees the progress on the return
        JsonNode mine = data(getAs(d.token(), RETURNS + "/" + returnId).andExpect(status().isOk()));
        assertThat(mine.get("refunds").get(0).get("status").asText()).isEqualTo("REFUNDED");
        // terminal: no more transitions
        patchAs(admin(), ADMIN_REFUNDS + "/" + refundId, Map.of("status", "FAILED", "note", "x"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void theDefaultAmountIsTheLineValueAndLeavesThePaymentPartiallyRefunded() throws Exception {
        ReceivedReturn r = receivedReturn(5);
        JsonNode refund = createRefund(Map.of("returnId", r.returnId()));
        assertThat(refund.get("amount").decimalValue()).isEqualByComparingTo("1000.00");
        assertThat(refund.get("paymentAmount").decimalValue()).isEqualByComparingTo("1148.00");
        assertThat(refund.get("refundableRemaining").decimalValue()).isEqualByComparingTo("148.00");
        walkToRefunded(refund.get("id").asLong());
        assertThat(paymentStatus(r.order().id())).isEqualTo("PARTIALLY_REFUNDED");
        assertThat(orderPaymentStatus(r.order().id())).isEqualTo("PARTIALLY_REFUNDED");
        assertThat(orderStatus(r.order().id())).isEqualTo("REFUNDED");
    }

    // ---- guards -----------------------------------------------------------------------------------------------

    @Test
    void overRefundIsRejected() throws Exception {
        ReceivedReturn r = receivedReturn(5);
        JsonNode err = errorOf(Map.of("returnId", r.returnId(), "amount", new BigDecimal("1148.01")), 422);
        assertThat(err.get("code").asText()).isEqualTo("REFUND_EXCEEDS_PAYMENT");
        postAs(admin(), ADMIN_REFUNDS, Map.of("returnId", r.returnId(), "amount", 0)).andExpect(status().isBadRequest());
        assertThat(paymentStatus(r.order().id())).isEqualTo("COD_COLLECTED"); // nothing was created
        createRefund(Map.of("returnId", r.returnId(), "amount", new BigDecimal("1148.00")));
    }

    @Test
    void theSameReturnCannotBeRefundedTwiceButAFailedRefundCanBeRetried() throws Exception {
        ReceivedReturn r = receivedReturn(5);
        long first = createRefund(Map.of("returnId", r.returnId(), "amount", new BigDecimal("500.00"))).get("id").asLong();
        JsonNode dup = errorOf(Map.of("returnId", r.returnId(), "amount", new BigDecimal("100.00")), 409);
        assertThat(dup.get("code").asText()).isEqualTo("REFUND_ALREADY_EXISTS");

        // a failure needs a note, then the payment goes back to what it was and a new refund may be opened
        patchAs(admin(), ADMIN_REFUNDS + "/" + first, Map.of("status", "FAILED")).andExpect(status().isBadRequest());
        patchRefund(first, "FAILED", "Customer unreachable", null);
        assertThat(paymentStatus(r.order().id())).isEqualTo("COD_COLLECTED");
        assertThat(orderPaymentStatus(r.order().id())).isEqualTo("COD_COLLECTED");
        JsonNode retry = createRefund(Map.of("returnId", r.returnId(), "amount", new BigDecimal("500.00")));
        assertThat(retry.get("id").asLong()).isNotEqualTo(first);

        // a delivered order that was not cancelled cannot be refunded without a return
        JsonNode err = errorOf(Map.of("orderId", r.order().id(), "amount", new BigDecimal("1")), 422);
        assertThat(err.get("code").asText()).isEqualTo("REFUND_NOT_APPLICABLE"); // order is not cancelled
    }

    @Test
    void aRefundNeedsAReceivedReturn() throws Exception {
        ProductVariant variant = newVariant(5);
        Delivered d = deliveredOrder(variant, 1);
        long returnId = requestReturn(d, d.itemId(), 1).get("id").asLong();
        JsonNode err = errorOf(Map.of("returnId", returnId), 422);
        assertThat(err.get("code").asText()).isEqualTo("RETURN_NOT_RECEIVED");
        adminAct(returnId, "APPROVE", null, null);
        assertThat(errorOf(Map.of("returnId", returnId), 422).get("code").asText()).isEqualTo("RETURN_NOT_RECEIVED");
    }

    @Test
    void exchangesAndUnrelatedOrdersAreNotRefundable() throws Exception {
        ProductVariant variant = newVariant(5);
        Delivered d = deliveredOrder(variant, 1);
        Map<String, Object> body = Map.of("orderItemId", d.itemId(), "quantity", 1, "type", "EXCHANGE", "reason", "WRONG_SIZE");
        long exchange = data(postAs(d.token(), "/api/v1/orders/" + d.number() + "/returns", body).andExpect(status().isCreated()))
                .get("id").asLong();
        receive(exchange, false);
        assertThat(errorOf(Map.of("returnId", exchange), 422).get("code").asText()).isEqualTo("REFUND_NOT_APPLICABLE");
        // a delivered order that was never cancelled and has no return to point at
        assertThat(errorOf(Map.of("orderId", d.id()), 422).get("code").asText()).isEqualTo("REFUND_NOT_APPLICABLE");
        assertThat(errorOf(Map.of("reason", "x"), 400).get("code").asText()).isEqualTo("REFUND_TARGET_REQUIRED");
        postAs(admin(), ADMIN_REFUNDS, Map.of("returnId", 99999999)).andExpect(status().isNotFound());
    }

    @Test
    void aCancelledCashOnDeliveryOrderHasNothingToRefund() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);
        long id = order.get("id").asLong();
        postAs(admin(), ADMIN_ORDERS + "/" + id + "/cancel", Map.of("reason", "Out of stock")).andExpect(status().isOk());
        assertThat(errorOf(Map.of("orderId", id), 422).get("code").asText()).isEqualTo("REFUND_NOT_APPLICABLE");
    }

    @Test
    void theWorkflowRefusesSkippedAndReversedSteps() throws Exception {
        ReceivedReturn r = receivedReturn(5);
        long id = createRefund(Map.of("returnId", r.returnId())).get("id").asLong();
        for (String to : new String[] {"PROCESSING", "REFUNDED", "REQUESTED"}) {
            JsonNode err = error(patchAs(admin(), ADMIN_REFUNDS + "/" + id, Map.of("status", to, "note", "x"))
                    .andExpect(status().isUnprocessableEntity()));
            assertThat(err.get("code").asText()).isEqualTo("INVALID_REFUND_TRANSITION");
        }
        patchRefund(id, "APPROVED", null, null);
        patchAs(admin(), ADMIN_REFUNDS + "/" + id, Map.of("status", "APPROVED")).andExpect(status().isUnprocessableEntity());
        patchRefund(id, "PROCESSING", null, null);
        // a cash-on-delivery refund is an offline payout: no provider id may be recorded
        JsonNode err = error(patchAs(admin(), ADMIN_REFUNDS + "/" + id,
                Map.of("status", "REFUNDED", "providerRefundId", "rfnd_123")).andExpect(status().isBadRequest()));
        assertThat(err.get("code").asText()).isEqualTo("PROVIDER_REFUND_ID_NOT_ALLOWED");
        patchAs(admin(), ADMIN_REFUNDS + "/" + id, Map.of("status", "NOPE")).andExpect(status().isBadRequest());
        patchRefund(id, "REFUNDED", null, null);
    }

    // ---- prepaid cancelled order ------------------------------------------------------------------------------

    @Test
    void aCancelledPrepaidOrderRefundIsWorkedFromTheRowTheCancellationOpened() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);
        long id = order.get("id").asLong();
        // make it look like a captured online payment (online payments cannot be switched on in tests)
        jdbc.getJdbcTemplate().update("UPDATE payments SET provider = 'RAZORPAY', method = 'upi', status = 'CAPTURED', "
                + "provider_payment_id = ? WHERE order_id = ?", "pay_" + random(), id);
        jdbc.getJdbcTemplate().update("UPDATE orders SET payment_method = 'ONLINE', payment_status = 'CAPTURED' WHERE id = ?", id);

        postAs(admin(), ADMIN_ORDERS + "/" + id + "/cancel", Map.of("reason", "Customer asked")).andExpect(status().isOk());
        assertThat(orderStatus(id)).isEqualTo("CANCELLED");
        assertThat(paymentStatus(id)).isEqualTo("REFUND_PENDING");

        JsonNode list = data(getAs(admin(), ADMIN_REFUNDS + "?status=REQUESTED&q=" + order.get("orderNumber").asText())
                .andExpect(status().isOk()));
        assertThat(list.get("totalItems").asInt()).isEqualTo(1);
        JsonNode row = list.get("items").get(0);
        assertThat(row.get("amount").decimalValue()).isEqualByComparingTo("1148.00");
        assertThat(row.get("offline").asBoolean()).isFalse();
        // the cancellation already reserved the full amount: a second refund for the order is over the cap
        assertThat(errorOf(Map.of("orderId", id), 422).get("code").asText()).isEqualTo("REFUND_EXCEEDS_PAYMENT");

        long refundId = row.get("id").asLong();
        patchRefund(refundId, "APPROVED", null, null);
        patchRefund(refundId, "PROCESSING", null, null);
        JsonNode done = patchRefund(refundId, "REFUNDED", null, "rfnd_" + random());
        assertThat(done.get("providerRefundId").asText()).startsWith("rfnd_");
        assertThat(paymentStatus(id)).isEqualTo("REFUNDED");
        assertThat(orderPaymentStatus(id)).isEqualTo("REFUNDED");
        assertThat(orderStatus(id)).isEqualTo("CANCELLED"); // a cancelled order stays cancelled
    }

    @Test
    void anAdminCanOpenARefundForACancelledPrepaidOrderThatHasNone() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode placed = placeOrder(shopper);
        long id = placed.get("id").asLong();
        String number = placed.get("orderNumber").asText();
        jdbc.getJdbcTemplate().update("UPDATE payments SET provider = 'RAZORPAY', method = 'card', status = 'CAPTURED', "
                + "provider_payment_id = ? WHERE order_id = ?", "pay_" + random(), id);
        jdbc.getJdbcTemplate().update("UPDATE orders SET payment_method = 'ONLINE', payment_status = 'CAPTURED' WHERE id = ?", id);
        postAs(admin(), ADMIN_ORDERS + "/" + id + "/cancel", Map.of("reason", "Customer asked")).andExpect(status().isOk());
        // the cancellation's own REQUESTED refund fails, then the admin opens a partial one by hand
        JsonNode list = data(getAs(admin(), ADMIN_REFUNDS + "?status=REQUESTED&q=" + number));
        assertThat(list.get("totalItems").asInt()).isEqualTo(1);
        long cancelRefund = list.get("items").get(0).get("id").asLong();
        patchRefund(cancelRefund, "FAILED", "Gateway down", null);
        assertThat(paymentStatus(id)).isEqualTo("CAPTURED");
        JsonNode manual = createRefund(Map.of("orderId", id, "amount", new BigDecimal("400.00")));
        assertThat(manual.get("amount").decimalValue()).isEqualByComparingTo("400.00");
        assertThat(manual.has("returnId")).isFalse();
        walkToRefunded(manual.get("id").asLong());
        assertThat(paymentStatus(id)).isEqualTo("PARTIALLY_REFUNDED");
    }

    // ---- listing and authorisation ----------------------------------------------------------------------------

    @Test
    void refundListFiltersByStatusAndReturn() throws Exception {
        ReceivedReturn r = receivedReturn(5);
        long id = createRefund(Map.of("returnId", r.returnId())).get("id").asLong();
        JsonNode byReturn = data(getAs(admin(), ADMIN_REFUNDS + "?returnId=" + r.returnId()).andExpect(status().isOk()));
        assertThat(byReturn.get("totalItems").asInt()).isEqualTo(1);
        assertThat(byReturn.get("items").get(0).get("id").asLong()).isEqualTo(id);
        assertThat(byReturn.get("items").get(0).get("customerEmail").asText()).isNotBlank();
        JsonNode refunded = data(getAs(admin(), ADMIN_REFUNDS + "?status=REFUNDED&returnId=" + r.returnId()));
        assertThat(refunded.get("totalItems").asInt()).isZero();
        assertThat(data(getAs(admin(), ADMIN_REFUNDS + "/" + id).andExpect(status().isOk())).get("returnId").asLong())
                .isEqualTo(r.returnId());
        getAs(admin(), ADMIN_REFUNDS + "/99999999").andExpect(status().isNotFound());
        getAs(admin(), ADMIN_REFUNDS + "?status=NOPE").andExpect(status().isBadRequest());
    }

    @Test
    void customersGet403AndAnonymousGets401OnTheAdminRefundRoutes() throws Exception {
        TestUser customer = newCustomer();
        String t = customer.token();
        getAs(t, ADMIN_REFUNDS).andExpect(status().isForbidden());
        getAs(t, ADMIN_REFUNDS + "/1").andExpect(status().isForbidden());
        postAs(t, ADMIN_REFUNDS, Map.of("returnId", 1)).andExpect(status().isForbidden());
        patchAs(t, ADMIN_REFUNDS + "/1", Map.of("status", "APPROVED")).andExpect(status().isForbidden());
        mvc.perform(get(ADMIN_REFUNDS)).andExpect(status().isUnauthorized());
    }
}
