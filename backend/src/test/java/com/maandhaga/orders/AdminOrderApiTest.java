package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.repository.ShipmentRepository;
import com.maandhaga.support.TestAuth.TestUser;

class AdminOrderApiTest extends AbstractOrderTest {

    private static final String BASE = "/api/v1/admin/orders";

    @Autowired PaymentRepository paymentRepository;
    @Autowired ShipmentRepository shipmentRepository;

    private String admin;

    private String admin() {
        if (admin == null) {
            admin = testAuth.adminToken();
        }
        return admin;
    }

    private JsonNode place(ProductVariant variant, Shopper shopper) throws Exception {
        return placeOrder(shopper);
    }

    private JsonNode adminDetail(Long id) throws Exception {
        return data(getAs(admin(), BASE + "/" + id).andExpect(status().isOk()));
    }

    private String statusOf(Long id) throws Exception {
        return adminDetail(id).get("order").get("status").asText();
    }

    private void toProcessing(Long id) throws Exception {
        postAs(admin(), BASE + "/" + id + "/confirm-cod", Map.of()).andExpect(status().isOk());
        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "PROCESSING")).andExpect(status().isOk());
    }

    // ---- authorization ------------------------------------------------------------------------------------

    @Test
    void customersGet403AndAnonymousGets401OnEveryAdminOrderEndpoint() throws Exception {
        TestUser customer = newCustomer();
        String t = customer.token();
        getAs(t, BASE).andExpect(status().isForbidden());
        getAs(t, BASE + "/1").andExpect(status().isForbidden());
        patchAs(t, BASE + "/1/status", Map.of("status", "CONFIRMED")).andExpect(status().isForbidden());
        postAs(t, BASE + "/1/confirm-cod", Map.of()).andExpect(status().isForbidden());
        postAs(t, BASE + "/1/shipment", Map.of("courier", "X")).andExpect(status().isForbidden());
        postAs(t, BASE + "/1/cancel", Map.of("reason", "x")).andExpect(status().isForbidden());

        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "/1")).andExpect(status().isUnauthorized());
    }

    @Test
    void customerCannotChangeAnOrderThroughTheAdminApi() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = place(variant, shopper);
        Long id = order.get("id").asLong();
        postAs(shopper.token(), BASE + "/" + id + "/cancel", Map.of("reason", "hack")).andExpect(status().isForbidden());
        patchAs(shopper.token(), BASE + "/" + id + "/status", Map.of("status", "DELIVERED"))
                .andExpect(status().isForbidden());
        assertThat(statusOf(id)).isEqualTo("PLACED");
    }

    @Test
    void adminsAndSuperAdminsMayManageOrders() throws Exception {
        getAs(admin(), BASE).andExpect(status().isOk());
        getAs(testAuth.superAdminToken(), BASE).andExpect(status().isOk());
    }

    // ---- list ---------------------------------------------------------------------------------------------

    @Test
    void listSearchesByNumberEmailPhoneNameStatusAndDate() throws Exception {
        ProductVariant variant = newVariant(10);
        Shopper a = shopperWithCart(variant, 1);
        JsonNode orderA = place(variant, a);
        Shopper b = shopperWithCart(variant, 1);
        JsonNode orderB = place(variant, b);
        String numberA = orderA.get("orderNumber").asText();

        // by order number
        JsonNode byNumber = data(getAs(admin(), BASE + "?q=" + numberA.toLowerCase()).andExpect(status().isOk()));
        assertThat(byNumber.get("totalItems").asLong()).isEqualTo(1);
        JsonNode row = byNumber.get("items").get(0);
        assertThat(row.get("orderNumber").asText()).isEqualTo(numberA);
        assertThat(row.get("status").asText()).isEqualTo("PLACED");
        assertThat(row.get("customerEmail").asText()).isEqualTo(a.user().email());
        assertThat(row.get("itemCount").asInt()).isEqualTo(1);
        assertThat(row.get("customerName").asText()).isEqualTo("Asha Rao");

        // by (unique) e-mail, upper-cased input
        JsonNode byEmail = data(getAs(admin(), BASE + "?q=" + b.user().email().toUpperCase()).andExpect(status().isOk()));
        assertThat(byEmail.get("totalItems").asLong()).isEqualTo(1);
        assertThat(byEmail.get("items").get(0).get("orderNumber").asText()).isEqualTo(orderB.get("orderNumber").asText());

        // by phone and name (shared by both fixtures, so at least both orders match)
        assertThat(data(getAs(admin(), BASE + "?q=9876543210&size=100")).get("totalItems").asLong())
                .isGreaterThanOrEqualTo(2);
        assertThat(data(getAs(admin(), BASE + "?q=asha rao&size=100")).get("totalItems").asLong())
                .isGreaterThanOrEqualTo(2);
        assertThat(data(getAs(admin(), BASE + "?q=no-such-order-" + random())).get("totalItems").asLong()).isZero();

        // by status: confirm A, then PLACED must no longer contain it and CONFIRMED must
        postAs(admin(), BASE + "/" + orderA.get("id").asLong() + "/confirm-cod", Map.of()).andExpect(status().isOk());
        JsonNode confirmed = data(getAs(admin(), BASE + "?status=CONFIRMED&q=" + numberA).andExpect(status().isOk()));
        assertThat(confirmed.get("totalItems").asLong()).isEqualTo(1);
        assertThat(data(getAs(admin(), BASE + "?status=PLACED&q=" + numberA)).get("totalItems").asLong()).isZero();

        // by date (Indian calendar day)
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        assertThat(data(getAs(admin(), BASE + "?q=" + numberA + "&from=" + today + "&to=" + today))
                .get("totalItems").asLong()).isEqualTo(1);
        assertThat(data(getAs(admin(), BASE + "?q=" + numberA + "&from=" + today.plusDays(1)))
                .get("totalItems").asLong()).isZero();
        assertThat(data(getAs(admin(), BASE + "?q=" + numberA + "&to=" + today.minusDays(1)))
                .get("totalItems").asLong()).isZero();
        getAs(admin(), BASE + "?status=NOT_A_STATUS").andExpect(status().isBadRequest());
        getAs(admin(), BASE + "?from=yesterday").andExpect(status().isBadRequest());
        getAs(admin(), BASE + "?from=" + today + "&to=" + today.minusDays(3)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_DATE_RANGE"));
    }

    @Test
    void listIsPagedNewestFirst() throws Exception {
        ProductVariant variant = newVariant(10);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode first = place(variant, shopper);
        addToCart(shopper.token(), variant.getId(), 1);
        JsonNode second = place(variant, shopper);
        String q = "&q=" + shopper.user().email();

        JsonNode page = data(getAs(admin(), BASE + "?size=1&page=0" + q).andExpect(status().isOk()));
        assertThat(page.get("totalItems").asLong()).isEqualTo(2);
        assertThat(page.get("totalPages").asInt()).isEqualTo(2);
        assertThat(page.get("items").get(0).get("orderNumber").asText()).isEqualTo(second.get("orderNumber").asText());
        JsonNode page2 = data(getAs(admin(), BASE + "?size=1&page=1" + q));
        assertThat(page2.get("items").get(0).get("orderNumber").asText()).isEqualTo(first.get("orderNumber").asText());
    }

    // ---- detail -------------------------------------------------------------------------------------------

    @Test
    void detailShowsItemsPaymentHistoryCustomerAndNextStatuses() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        Long id = place(variant, shopper).get("id").asLong();

        JsonNode d = adminDetail(id);
        assertThat(d.get("order").get("items")).hasSize(1);
        assertThat(d.get("order").get("status").asText()).isEqualTo("PLACED");
        assertThat(d.get("customer").get("id").asLong()).isEqualTo(shopper.user().id());
        assertThat(d.get("customer").get("email").asText()).isEqualTo(shopper.user().email());
        assertThat(d.get("payment").get("provider").asText()).isEqualTo("COD");
        assertThat(d.get("payment").get("status").asText()).isEqualTo("COD_PENDING");
        assertThat(d.get("history")).hasSize(1);
        assertThat(d.get("history").get(0).get("toStatus").asText()).isEqualTo("PLACED");
        assertThat(d.get("history").get(0).get("actorUserId").asLong()).isEqualTo(shopper.user().id());
        assertThat(d.get("shipments")).isEmpty();
        List<String> next = new ArrayList<>();
        d.get("allowedNextStatuses").forEach(n -> next.add(n.asText()));
        assertThat(next).containsExactlyInAnyOrder("CONFIRMED", "CANCELLED");

        getAs(admin(), BASE + "/999999999").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("ORDER_NOT_FOUND"));
    }

    // ---- the whole fulfilment flow ------------------------------------------------------------------------

    @Test
    void fullCodFlowFromPlacedToDelivered() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode placed = place(variant, shopper);
        Long id = placed.get("id").asLong();

        JsonNode confirmed = data(postAs(admin(), BASE + "/" + id + "/confirm-cod", Map.of())
                .andExpect(status().isOk()));
        assertThat(confirmed.get("order").get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(confirmed.get("order").has("confirmedAt")).isTrue();

        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "PROCESSING", "note", "Packing now"))
                .andExpect(status().isOk());

        // SHIPPED only through the shipment endpoint
        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "SHIPPED"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("SHIPMENT_REQUIRED"));

        JsonNode shipped = data(postAs(admin(), BASE + "/" + id + "/shipment",
                Map.of("courier", "Delhivery", "trackingNumber", "DL998877",
                        "trackingUrl", "https://track.example/DL998877")).andExpect(status().isOk()));
        assertThat(shipped.get("order").get("status").asText()).isEqualTo("SHIPPED");
        assertThat(shipped.get("order").has("shippedAt")).isTrue();
        assertThat(shipped.get("shipments")).hasSize(1);
        assertThat(shipped.get("shipments").get(0).get("courier").asText()).isEqualTo("Delhivery");
        assertThat(shipped.get("shipments").get(0).get("status").asText()).isEqualTo("SHIPPED");
        assertThat(shipmentRepository.findFirstByOrderIdOrderByIdDesc(id)).isPresent();

        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "OUT_FOR_DELIVERY"))
                .andExpect(status().isOk());
        JsonNode delivered = data(patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "DELIVERED"))
                .andExpect(status().isOk()));

        JsonNode order = delivered.get("order");
        assertThat(order.get("status").asText()).isEqualTo("DELIVERED");
        assertThat(order.has("deliveredAt")).isTrue();
        assertThat(order.get("paymentStatus").asText()).isEqualTo("COD_COLLECTED");
        assertThat(delivered.get("payment").get("status").asText()).isEqualTo("COD_COLLECTED");
        assertThat(delivered.get("payment").has("capturedAt")).isTrue();
        assertThat(delivered.get("shipments").get(0).get("status").asText()).isEqualTo("DELIVERED");
        assertThat(delivered.get("shipments").get(0).has("deliveredAt")).isTrue();
        assertThat(paymentRepository.findFirstByOrderIdOrderByIdDesc(id)).hasValueSatisfying(p ->
                assertThat(p.getStatus().name()).isEqualTo("COD_COLLECTED"));
        assertThat(delivered.get("allowedNextStatuses")).isEmpty(); // RETURN_REQUESTED belongs to the returns flow

        // the history has one row per step with the acting admin
        JsonNode history = delivered.get("history");
        assertThat(history).hasSize(6);
        List<String> steps = new ArrayList<>();
        history.forEach(h -> steps.add(h.get("toStatus").asText()));
        assertThat(steps).containsExactly("PLACED", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY",
                "DELIVERED");
        assertThat(history.get(2).get("note").asText()).isEqualTo("Packing now");
        assertThat(history.get(3).get("note").asText()).contains("Delhivery").contains("DL998877");
        assertThat(history.get(1).get("actorName").asText()).startsWith("Test ADMIN");

        // the customer sees the same story
        JsonNode tracking = data(getAs(shopper.token(), "/api/v1/orders/" + placed.get("orderNumber").asText()
                + "/tracking"));
        assertThat(tracking.get("status").asText()).isEqualTo("DELIVERED");
        assertThat(tracking.get("history")).hasSize(6);
        assertThat(tracking.get("shipment").get("status").asText()).isEqualTo("DELIVERED");
        assertThat(onHand(variant.getId())).isEqualTo(4); // delivered stock stays sold
    }

    // ---- illegal moves ------------------------------------------------------------------------------------

    @Test
    void illegalTransitionsAreRejectedWithNoSideEffects() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        Long id = place(variant, shopper).get("id").asLong();

        for (String target : List.of("DELIVERED", "OUT_FOR_DELIVERY", "PROCESSING")) {
            patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", target))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("INVALID_STATUS_TRANSITION"));
        }
        postAs(admin(), BASE + "/" + id + "/shipment", Map.of("courier", "DTDC"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_STATUS_TRANSITION"));
        assertThat(shipmentRepository.findFirstByOrderIdOrderByIdDesc(id)).isEmpty();
        assertThat(statusOf(id)).isEqualTo("PLACED");

        // confirming twice
        postAs(admin(), BASE + "/" + id + "/confirm-cod", Map.of()).andExpect(status().isOk());
        postAs(admin(), BASE + "/" + id + "/confirm-cod", Map.of()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_STATUS_TRANSITION"));

        // statuses that are not settable by hand, and garbage
        for (String target : List.of("PLACED", "RETURN_REQUESTED", "RETURNED", "REFUNDED", "EXPIRED",
                "PAYMENT_FAILED", "PENDING_PAYMENT")) {
            patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", target))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("STATUS_NOT_SETTABLE"));
        }
        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "TELEPORTED")).andExpect(status().isBadRequest());
        patchAs(admin(), BASE + "/" + id + "/status", Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        assertThat(statusOf(id)).isEqualTo("CONFIRMED");
        assertThat(adminDetail(id).get("history")).hasSize(2);
    }

    @Test
    void shipmentRequestIsValidated() throws Exception {
        ProductVariant variant = newVariant(5);
        Long id = place(variant, shopperWithCart(variant, 1)).get("id").asLong();
        toProcessing(id);
        postAs(admin(), BASE + "/" + id + "/shipment", Map.of("trackingNumber", "X1"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        postAs(admin(), BASE + "/" + id + "/shipment", Map.of("courier", "DTDC", "trackingUrl", "javascript:alert(1)"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        assertThat(statusOf(id)).isEqualTo("PROCESSING");
        // tracking details are optional
        postAs(admin(), BASE + "/" + id + "/shipment", Map.of("courier", "India Post")).andExpect(status().isOk());
        assertThat(statusOf(id)).isEqualTo("SHIPPED");
    }

    // ---- admin cancellation -------------------------------------------------------------------------------

    @Test
    void adminCancelRestocksAndRecordsTheReason() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 2);
        Long id = place(variant, shopper).get("id").asLong();
        toProcessing(id);
        assertThat(onHand(variant.getId())).isEqualTo(3);

        postAs(admin(), BASE + "/" + id + "/cancel", Map.of()).andExpect(status().isBadRequest());
        JsonNode cancelled = data(postAs(admin(), BASE + "/" + id + "/cancel", Map.of("reason", "Out of fabric"))
                .andExpect(status().isOk()));

        assertThat(cancelled.get("order").get("status").asText()).isEqualTo("CANCELLED");
        assertThat(cancelled.get("order").get("cancelReason").asText()).isEqualTo("Out of fabric");
        assertThat(cancelled.get("order").has("cancelledAt")).isTrue();
        assertThat(onHand(variant.getId())).isEqualTo(5);
        JsonNode last = cancelled.get("history").get(cancelled.get("history").size() - 1);
        assertThat(last.get("toStatus").asText()).isEqualTo("CANCELLED");
        assertThat(last.get("note").asText()).isEqualTo("Out of fabric");
        assertThat(cancelled.get("allowedNextStatuses")).isEmpty();

        // a second cancel is an illegal transition and restocks nothing more
        postAs(admin(), BASE + "/" + id + "/cancel", Map.of("reason", "again")).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_STATUS_TRANSITION"));
        assertThat(onHand(variant.getId())).isEqualTo(5);
    }

    @Test
    void statusPatchToCancelledCancelsWithRestockAndNeedsAReason() throws Exception {
        ProductVariant variant = newVariant(5);
        Long id = place(variant, shopperWithCart(variant, 1)).get("id").asLong();
        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "CANCELLED"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("REASON_REQUIRED"));
        assertThat(onHand(variant.getId())).isEqualTo(4);
        patchAs(admin(), BASE + "/" + id + "/status", Map.of("status", "CANCELLED", "note", "Duplicate order"))
                .andExpect(status().isOk());
        assertThat(statusOf(id)).isEqualTo("CANCELLED");
        assertThat(onHand(variant.getId())).isEqualTo(5);
    }

    @Test
    void aShippedOrderCannotBeCancelledByAnAdminEither() throws Exception {
        ProductVariant variant = newVariant(5);
        Long id = place(variant, shopperWithCart(variant, 1)).get("id").asLong();
        toProcessing(id);
        postAs(admin(), BASE + "/" + id + "/shipment", Map.of("courier", "DTDC")).andExpect(status().isOk());

        postAs(admin(), BASE + "/" + id + "/cancel", Map.of("reason", "too late")).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_STATUS_TRANSITION"));
        assertThat(statusOf(id)).isEqualTo("SHIPPED");
        assertThat(onHand(variant.getId())).isEqualTo(4);
    }
}
