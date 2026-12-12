package com.maandhaga.returns;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.orders.AbstractOrderTest;
import com.maandhaga.support.TestAuth.TestUser;

/**
 * Fixtures of the returns-task tests: a delivered cash-on-delivery order is reached through the real admin order
 * API. These tests commit rows, so returns and refunds (which {@link AbstractOrderTest#cleanUp()} does not know
 * about) are removed first, for every customer created through {@link #newCustomer()}.
 */
public abstract class AbstractReturnTest extends AbstractOrderTest {

    protected static final String RETURNS = "/api/v1/returns";
    protected static final String ADMIN_RETURNS = "/api/v1/admin/returns";
    protected static final String ADMIN_REFUNDS = "/api/v1/admin/refunds";
    protected static final String ADMIN_ORDERS = "/api/v1/admin/orders";

    private final List<Long> customerIds = new ArrayList<>();
    private String admin;
    private TestUser adminUser;

    @Override
    protected TestUser newCustomer() {
        TestUser u = super.newCustomer();
        customerIds.add(u.id());
        return u;
    }

    @AfterEach
    void cleanReturnRows() {
        if (customerIds.isEmpty()) {
            return;
        }
        MapSqlParameterSource u = new MapSqlParameterSource("u", customerIds);
        String orders = "SELECT id FROM orders WHERE user_id IN (:u)";
        jdbc.update("DELETE FROM refunds WHERE order_id IN (" + orders + ")", u);
        jdbc.update("DELETE FROM returns WHERE order_id IN (" + orders + ")", u);
        customerIds.clear();
    }

    protected TestUser adminUser() {
        if (adminUser == null) {
            adminUser = testAuth.newAdmin();
            admin = adminUser.token();
        }
        return adminUser;
    }

    protected String admin() {
        adminUser();
        return admin;
    }

    /** A delivered order: its ids, the shopper and the order lines. */
    protected record Delivered(Shopper shopper, long id, String number, List<Long> itemIds, JsonNode order) {
        String token() {
            return shopper.user().token();
        }

        long itemId() {
            return itemIds.get(0);
        }
    }

    /** Places a COD order of one variant (quantity {@code qty}) and walks it to DELIVERED through the admin API. */
    protected Delivered deliveredOrder(ProductVariant variant, int qty) throws Exception {
        Shopper shopper = shopperWithCart(variant, qty);
        return deliver(shopper);
    }

    /** Places the shopper's current cart as a COD order and delivers it. */
    protected Delivered deliver(Shopper shopper) throws Exception {
        JsonNode order = placeOrder(shopper);
        long id = order.get("id").asLong();
        postAs(admin(), ADMIN_ORDERS + "/" + id + "/confirm-cod", Map.of()).andExpect(status().isOk());
        patchAs(admin(), ADMIN_ORDERS + "/" + id + "/status", Map.of("status", "PROCESSING")).andExpect(status().isOk());
        postAs(admin(), ADMIN_ORDERS + "/" + id + "/shipment", Map.of("courier", "Delhivery", "trackingNumber", "T" + random()))
                .andExpect(status().isOk());
        patchAs(admin(), ADMIN_ORDERS + "/" + id + "/status", Map.of("status", "DELIVERED")).andExpect(status().isOk());
        List<Long> itemIds = new ArrayList<>();
        order.get("items").forEach(i -> itemIds.add(i.get("id").asLong()));
        return new Delivered(shopper, id, order.get("orderNumber").asText(), itemIds, order);
    }

    protected void setDeliveredAgo(long orderId, Duration ago) {
        jdbc.update("UPDATE orders SET delivered_at = :t WHERE id = :id",
                new MapSqlParameterSource("t", java.sql.Timestamp.from(Instant.now().minus(ago))).addValue("id", orderId));
    }

    protected Map<String, Object> returnBody(long itemId, int qty) {
        return Map.of("orderItemId", itemId, "quantity", qty, "type", "RETURN", "reason", "WRONG_SIZE");
    }

    /** Files a return request as the order's customer; expects 201 and returns the return JSON. */
    protected JsonNode requestReturn(Delivered d, long itemId, int qty) throws Exception {
        return data(postAs(d.token(), "/api/v1/orders/" + d.number() + "/returns", returnBody(itemId, qty))
                .andExpect(status().isCreated()));
    }

    protected JsonNode adminAct(long returnId, String action, String note, Boolean restock) throws Exception {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("action", action);
        if (note != null) {
            body.put("note", note);
        }
        if (restock != null) {
            body.put("restock", restock);
        }
        return data(patchAs(admin(), ADMIN_RETURNS + "/" + returnId, body).andExpect(status().isOk()));
    }

    /** Approve, pick up and receive (optionally restocking) a requested return. */
    protected void receive(long returnId, boolean restock) throws Exception {
        adminAct(returnId, "APPROVE", null, null);
        adminAct(returnId, "MARK_PICKED_UP", null, null);
        adminAct(returnId, "MARK_RECEIVED", null, restock);
    }

    protected String orderStatus(long orderId) {
        return jdbc.getJdbcTemplate().queryForObject("SELECT status FROM orders WHERE id = ?", String.class, orderId);
    }

    protected String orderPaymentStatus(long orderId) {
        return jdbc.getJdbcTemplate().queryForObject("SELECT payment_status FROM orders WHERE id = ?", String.class, orderId);
    }

    protected String paymentStatus(long orderId) {
        return jdbc.getJdbcTemplate().queryForObject("SELECT status FROM payments WHERE order_id = ?", String.class, orderId);
    }
}
