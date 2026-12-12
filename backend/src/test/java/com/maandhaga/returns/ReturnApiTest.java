package com.maandhaga.returns;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.support.TestAuth.TestUser;

class ReturnApiTest extends AbstractReturnTest {

    // ---- the return window ------------------------------------------------------------------------------------

    @Test
    void returnWindowDaySevenIsAcceptedAndDayEightIsRejected() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered day7 = deliveredOrder(variant, 1);
        setDeliveredAgo(day7.id(), Duration.ofDays(7));
        postAs(day7.token(), "/api/v1/orders/" + day7.number() + "/returns", returnBody(day7.itemId(), 1))
                .andExpect(status().isCreated());

        Delivered day8 = deliveredOrder(variant, 1);
        setDeliveredAgo(day8.id(), Duration.ofDays(8));
        postAs(day8.token(), "/api/v1/orders/" + day8.number() + "/returns", returnBody(day8.itemId(), 1))
                .andExpect(status().isUnprocessableEntity());
        JsonNode err = error(postAs(day8.token(), "/api/v1/orders/" + day8.number() + "/returns",
                returnBody(day8.itemId(), 1)));
        assertThat(err.get("code").asText()).isEqualTo("RETURN_WINDOW_EXPIRED");
        assertThat(orderStatus(day8.id())).isEqualTo("DELIVERED");
    }

    @Test
    void windowFollowsTheReturnsWindowDaysSetting() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        setDeliveredAgo(d.id(), Duration.ofDays(3));
        withSetting("returns.windowDays", "2", () -> {
            JsonNode err = error(postAs(d.token(), "/api/v1/orders/" + d.number() + "/returns",
                    returnBody(d.itemId(), 1)).andExpect(status().isUnprocessableEntity()));
            assertThat(err.get("code").asText()).isEqualTo("RETURN_WINDOW_EXPIRED");
        });
        withSetting("returns.windowDays", "3", () ->
                postAs(d.token(), "/api/v1/orders/" + d.number() + "/returns", returnBody(d.itemId(), 1))
                        .andExpect(status().isCreated()));
    }

    @Test
    void anOrderThatIsNotDeliveredCannotBeReturned() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);
        JsonNode err = error(postAs(shopper.user().token(),
                "/api/v1/orders/" + order.get("orderNumber").asText() + "/returns",
                returnBody(order.get("items").get(0).get("id").asLong(), 1)).andExpect(status().isUnprocessableEntity()));
        assertThat(err.get("code").asText()).isEqualTo("RETURN_NOT_ALLOWED");
    }

    // ---- quantity, duplicates, ownership, validation ----------------------------------------------------------

    @Test
    void overQuantityAndDuplicateOpenRequestsAreRejected() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 2);
        String url = "/api/v1/orders/" + d.number() + "/returns";

        JsonNode tooMany = error(postAs(d.token(), url, returnBody(d.itemId(), 3)).andExpect(status().isUnprocessableEntity()));
        assertThat(tooMany.get("code").asText()).isEqualTo("RETURN_QUANTITY_EXCEEDED");

        JsonNode first = requestReturn(d, d.itemId(), 1);
        assertThat(first.get("status").asText()).isEqualTo("REQUESTED");
        assertThat(orderStatus(d.id())).isEqualTo("RETURN_REQUESTED");

        JsonNode dup = error(postAs(d.token(), url, returnBody(d.itemId(), 1)).andExpect(status().isConflict()));
        assertThat(dup.get("code").asText()).isEqualTo("RETURN_ALREADY_OPEN");

        // once the only open request is received the order is RETURNED and takes no further requests
        receive(first.get("id").asLong(), false);
        JsonNode closed = error(postAs(d.token(), url, returnBody(d.itemId(), 1)).andExpect(status().isUnprocessableEntity()));
        assertThat(closed.get("code").asText()).isEqualTo("RETURN_NOT_ALLOWED");
    }

    @Test
    void unitsAlreadyReceivedAreNotReturnableAgainWhileAnotherLineIsStillOpen() throws Exception {
        ProductVariant a = newVariant(10);
        ProductVariant b = newVariant(10);
        Shopper shopper = shopperWithCart(a, 1);
        addToCart(shopper.user().token(), b.getId(), 2);
        Delivered d = deliver(shopper);
        long lineA = d.itemIds().get(0);
        long lineB = d.itemIds().get(1);
        String url = "/api/v1/orders/" + d.number() + "/returns";

        requestReturn(d, lineA, 1);                                   // keeps the order in RETURN_REQUESTED
        long firstB = requestReturn(d, lineB, 1).get("id").asLong();
        receive(firstB, false);
        assertThat(orderStatus(d.id())).isEqualTo("RETURN_REQUESTED");
        JsonNode exceeded = error(postAs(d.token(), url, returnBody(lineB, 2)).andExpect(status().isUnprocessableEntity()));
        assertThat(exceeded.get("code").asText()).isEqualTo("RETURN_QUANTITY_EXCEEDED");
        postAs(d.token(), url, returnBody(lineB, 1)).andExpect(status().isCreated());
    }

    @Test
    void aRejectedRequestFreesTheUnitsAgain() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 2);
        JsonNode first = requestReturn(d, d.itemId(), 2);
        adminAct(first.get("id").asLong(), "REJECT", "Worn item", null);
        assertThat(orderStatus(d.id())).isEqualTo("DELIVERED"); // nothing else is open: the order is delivered again
        requestReturn(d, d.itemId(), 2);
        assertThat(orderStatus(d.id())).isEqualTo("RETURN_REQUESTED");
    }

    @Test
    void anotherUsersOrderIsA404AndNothingIsCreated() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        TestUser stranger = newCustomer();
        JsonNode err = error(postAs(stranger.token(), "/api/v1/orders/" + d.number() + "/returns",
                returnBody(d.itemId(), 1)).andExpect(status().isNotFound()));
        assertThat(err.get("code").asText()).isEqualTo("ORDER_NOT_FOUND");
        getAs(stranger.token(), "/api/v1/orders/" + d.number() + "/return-options").andExpect(status().isNotFound());
        assertThat(orderStatus(d.id())).isEqualTo("DELIVERED");
        Integer rows = jdbc.getJdbcTemplate().queryForObject("SELECT count(*) FROM returns WHERE order_id = ?",
                Integer.class, d.id());
        assertThat(rows).isZero();
    }

    @Test
    void anItemOfAnotherOrderIsA404() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered mine = deliveredOrder(variant, 1);
        Delivered other = deliveredOrder(variant, 1);
        JsonNode err = error(postAs(mine.token(), "/api/v1/orders/" + mine.number() + "/returns",
                returnBody(other.itemId(), 1)).andExpect(status().isNotFound()));
        assertThat(err.get("code").asText()).isEqualTo("ORDER_ITEM_NOT_FOUND");
    }

    @Test
    void anotherUsersReturnIsA404AndTheListShowsOnlyMine() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered a = deliveredOrder(variant, 1);
        Delivered b = deliveredOrder(variant, 1);
        JsonNode ra = requestReturn(a, a.itemId(), 1);
        JsonNode rb = requestReturn(b, b.itemId(), 1);

        getAs(a.token(), RETURNS + "/" + rb.get("id").asLong()).andExpect(status().isNotFound());
        JsonNode mine = data(getAs(a.token(), RETURNS + "/" + ra.get("id").asLong()).andExpect(status().isOk()));
        assertThat(mine.get("orderNumber").asText()).isEqualTo(a.number());
        assertThat(mine.get("reasonLabel").asText()).isEqualTo("Size or fit is not right");

        JsonNode page = data(getAs(a.token(), RETURNS + "?page=0&size=10").andExpect(status().isOk()));
        assertThat(page.get("totalItems").asInt()).isEqualTo(1);
        assertThat(page.get("items").get(0).get("id").asLong()).isEqualTo(ra.get("id").asLong());
        mvc.perform(get(RETURNS)).andExpect(status().isUnauthorized());
    }

    @Test
    void requestValidation() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        String url = "/api/v1/orders/" + d.number() + "/returns";

        Map<String, Object> noReason = new HashMap<>(Map.of("orderItemId", d.itemId(), "quantity", 1));
        postAs(d.token(), url, noReason).andExpect(status().isBadRequest());
        postAs(d.token(), url, Map.of("orderItemId", d.itemId(), "quantity", 0, "reason", "WRONG_SIZE"))
                .andExpect(status().isBadRequest());
        postAs(d.token(), url, Map.of("orderItemId", d.itemId(), "quantity", 1, "reason", "BECAUSE"))
                .andExpect(status().isBadRequest());
        JsonNode other = error(postAs(d.token(), url, Map.of("orderItemId", d.itemId(), "quantity", 1, "reason", "OTHER"))
                .andExpect(status().isBadRequest()));
        assertThat(other.get("code").asText()).isEqualTo("COMMENTS_REQUIRED");
        postAs(d.token(), url, Map.of("orderItemId", d.itemId(), "quantity", 1, "reason", "OTHER", "comments", "Too short"))
                .andExpect(status().isCreated());
    }

    @Test
    void returnOptionsListWhatCanStillBeReturned() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 3);
        JsonNode before = data(getAs(d.token(), "/api/v1/orders/" + d.number() + "/return-options").andExpect(status().isOk()));
        assertThat(before.get("eligible").asBoolean()).isTrue();
        assertThat(before.get("windowDays").asInt()).isEqualTo(7);
        assertThat(before.get("items").get(0).get("returnableQuantity").asInt()).isEqualTo(3);
        assertThat(before.get("reasons").size()).isEqualTo(8);
        assertThat(before.has("returnableUntil")).isTrue();

        requestReturn(d, d.itemId(), 1);
        JsonNode open = data(getAs(d.token(), "/api/v1/orders/" + d.number() + "/return-options").andExpect(status().isOk()));
        assertThat(open.get("items").get(0).get("hasOpenRequest").asBoolean()).isTrue();
        assertThat(open.get("items").get(0).get("returnableQuantity").asInt()).isZero();

        setDeliveredAgo(d.id(), Duration.ofDays(20));
        JsonNode late = data(getAs(d.token(), "/api/v1/orders/" + d.number() + "/return-options").andExpect(status().isOk()));
        assertThat(late.get("eligible").asBoolean()).isFalse();
        assertThat(late.get("reasonCode").asText()).isEqualTo("RETURN_WINDOW_EXPIRED");

        JsonNode reasons = data(getAs(d.token(), RETURNS + "/reasons").andExpect(status().isOk()));
        assertThat(reasons.get(0).get("code").asText()).isEqualTo("WRONG_SIZE");
    }

    // ---- admin workflow ---------------------------------------------------------------------------------------

    @Test
    void adminWorkflowEnforcesAllowedTransitionsAndNotes() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        long id = requestReturn(d, d.itemId(), 1).get("id").asLong();
        String url = ADMIN_RETURNS + "/" + id;

        // allowed actions of a fresh request
        JsonNode detail = data(getAs(admin(), url).andExpect(status().isOk()));
        assertThat(detail.get("allowedActions")).extracting(JsonNode::asText).containsExactly("APPROVE", "REJECT");
        assertThat(detail.get("customerEmail").asText()).isNotBlank();
        assertThat(detail.get("orderStatus").asText()).isEqualTo("RETURN_REQUESTED");

        // illegal moves
        for (String action : new String[] {"MARK_PICKED_UP", "MARK_RECEIVED", "CLOSE"}) {
            JsonNode err = error(patchAs(admin(), url, Map.of("action", action)).andExpect(status().isUnprocessableEntity()));
            assertThat(err.get("code").asText()).isEqualTo("INVALID_RETURN_TRANSITION");
        }
        // reject needs a note
        JsonNode noNote = error(patchAs(admin(), url, Map.of("action", "REJECT")).andExpect(status().isBadRequest()));
        assertThat(noNote.get("code").asText()).isEqualTo("REASON_REQUIRED");
        patchAs(admin(), url, Map.of("action", "FLY")).andExpect(status().isBadRequest());

        assertThat(adminAct(id, "APPROVE", "Please keep the tags on", null).get("status").asText()).isEqualTo("APPROVED");
        JsonNode customerView = data(getAs(d.token(), RETURNS + "/" + id).andExpect(status().isOk()));
        assertThat(customerView.get("adminNote").asText()).isEqualTo("Please keep the tags on");
        JsonNode again = error(patchAs(admin(), url, Map.of("action", "APPROVE")).andExpect(status().isUnprocessableEntity()));
        assertThat(again.get("code").asText()).isEqualTo("INVALID_RETURN_TRANSITION");
        assertThat(adminAct(id, "MARK_PICKED_UP", null, null).get("status").asText()).isEqualTo("PICKED_UP");
        JsonNode received = adminAct(id, "MARK_RECEIVED", "Looks fine", false);
        assertThat(received.get("status").asText()).isEqualTo("RECEIVED");
        assertThat(received.get("orderStatus").asText()).isEqualTo("RETURNED");
        assertThat(adminAct(id, "CLOSE", null, null).get("status").asText()).isEqualTo("CLOSED");
        assertThat(orderStatus(d.id())).isEqualTo("RETURNED");
        patchAs(admin(), url, Map.of("action", "CLOSE")).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void restockPutsTheUnitsBackExactlyOnceAndOnlyWhenAsked() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered first = deliveredOrder(variant, 1);
        Delivered second = deliveredOrder(variant, 1);
        assertThat(onHand(variant.getId())).isEqualTo(8);

        long withoutRestock = requestReturn(first, first.itemId(), 1).get("id").asLong();
        receive(withoutRestock, false);
        assertThat(onHand(variant.getId())).isEqualTo(8);
        assertThat(data(getAs(admin(), ADMIN_RETURNS + "/" + withoutRestock)).get("restockedQuantity").asInt()).isZero();

        long withRestock = requestReturn(second, second.itemId(), 1).get("id").asLong();
        receive(withRestock, true);
        assertThat(onHand(variant.getId())).isEqualTo(9);
        JsonNode detail = data(getAs(admin(), ADMIN_RETURNS + "/" + withRestock).andExpect(status().isOk()));
        assertThat(detail.get("restockedQuantity").asInt()).isEqualTo(1);
        // a second MARK_RECEIVED is refused, so the stock cannot be added twice
        patchAs(admin(), ADMIN_RETURNS + "/" + withRestock, Map.of("action", "MARK_RECEIVED", "restock", true))
                .andExpect(status().isUnprocessableEntity());
        assertThat(onHand(variant.getId())).isEqualTo(9);
    }

    @Test
    void anOrderWithSeveralReturnsStaysRequestedUntilTheLastOneIsResolved() throws Exception {
        ProductVariant a = newVariant(10);
        ProductVariant b = newVariant(10);
        Shopper shopper = shopperWithCart(a, 1);
        addToCart(shopper.user().token(), b.getId(), 1);
        Delivered d = deliver(shopper);
        assertThat(d.itemIds()).hasSize(2);

        long first = requestReturn(d, d.itemIds().get(0), 1).get("id").asLong();
        long second = requestReturn(d, d.itemIds().get(1), 1).get("id").asLong();
        receive(first, true);
        assertThat(orderStatus(d.id())).isEqualTo("RETURN_REQUESTED"); // the second one is still open
        adminAct(second, "REJECT", "Not eligible", null);
        assertThat(orderStatus(d.id())).isEqualTo("RETURNED");           // one item came back
    }

    @Test
    void anExchangeNeverMakesTheOrderReturned() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        Map<String, Object> body = Map.of("orderItemId", d.itemId(), "quantity", 1, "type", "EXCHANGE", "reason", "WRONG_SIZE");
        long id = data(postAs(d.token(), "/api/v1/orders/" + d.number() + "/returns", body).andExpect(status().isCreated()))
                .get("id").asLong();
        receive(id, true);
        assertThat(orderStatus(d.id())).isEqualTo("DELIVERED");
    }

    @Test
    void adminListFiltersByStatusAndSearch() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        long id = requestReturn(d, d.itemId(), 1).get("id").asLong();

        JsonNode byNumber = data(getAs(admin(), ADMIN_RETURNS + "?q=" + d.number().toLowerCase()).andExpect(status().isOk()));
        assertThat(byNumber.get("totalItems").asInt()).isEqualTo(1);
        assertThat(byNumber.get("items").get(0).get("id").asLong()).isEqualTo(id);

        JsonNode requested = data(getAs(admin(), ADMIN_RETURNS + "?status=REQUESTED&q=" + d.number()).andExpect(status().isOk()));
        assertThat(requested.get("totalItems").asInt()).isEqualTo(1);
        JsonNode approved = data(getAs(admin(), ADMIN_RETURNS + "?status=APPROVED&q=" + d.number()).andExpect(status().isOk()));
        assertThat(approved.get("totalItems").asInt()).isZero();
        getAs(admin(), ADMIN_RETURNS + "?status=NOPE").andExpect(status().isBadRequest());
        getAs(admin(), ADMIN_RETURNS + "/99999999").andExpect(status().isNotFound());
    }

    // ---- authorisation ----------------------------------------------------------------------------------------

    @Test
    void customersGet403AndAnonymousGets401OnTheAdminReturnRoutes() throws Exception {
        ProductVariant variant = newVariant(10);
        Delivered d = deliveredOrder(variant, 1);
        long id = requestReturn(d, d.itemId(), 1).get("id").asLong();
        String t = d.token();

        getAs(t, ADMIN_RETURNS).andExpect(status().isForbidden());
        getAs(t, ADMIN_RETURNS + "/" + id).andExpect(status().isForbidden());
        patchAs(t, ADMIN_RETURNS + "/" + id, Map.of("action", "APPROVE")).andExpect(status().isForbidden());
        mvc.perform(get(ADMIN_RETURNS)).andExpect(status().isUnauthorized());
        assertThat(data(getAs(admin(), ADMIN_RETURNS + "/" + id)).get("status").asText()).isEqualTo("REQUESTED");
    }
}
