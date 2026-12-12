package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.support.TestAuth.TestUser;

/** Cart endpoints through MockMvc with real JWTs: add/update/remove, ownership, validation, coupon, merge. */
@Transactional
class CartApiTest extends AbstractCartTest {

    private static final String CART = "/api/v1/cart";

    @Autowired SiteSettingsService settings;

    private BigDecimal expectedShipping(BigDecimal discounted) {
        BigDecimal threshold = settings.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD);
        return discounted.compareTo(threshold) >= 0 ? BigDecimal.ZERO : settings.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE);
    }

    private static BigDecimal num(JsonNode n) {
        return n.decimalValue();
    }

    @Test
    void anonymousUsersCannotUseTheCart() throws Exception {
        mvc.perform(get(CART)).andExpect(status().isUnauthorized());
    }

    @Test
    void emptyCartIsReturnedWithoutCreatingOne() throws Exception {
        TestUser user = testAuth.newCustomer();
        JsonNode cart = data(getAs(user.token(), CART).andExpect(status().isOk()));
        assertThat(cart.get("items")).isEmpty();
        assertThat(cart.get("itemCount").asInt()).isZero();
        assertThat(num(cart.get("summary").get("total"))).isEqualByComparingTo("0");
        assertThat(num(cart.get("summary").get("shipping"))).isEqualByComparingTo("0");
        assertThat(cartRepository.findByUserId(user.id())).isEmpty();
    }

    @Test
    void addingItemsReturnsLinesAndAServerComputedSummary() throws Exception {
        TestUser user = testAuth.newCustomer();
        Product product = newProduct("1299.00", null);
        newImage(product, "/placeholders/product-1.svg", true);
        ProductVariant v = newVariant(product, "M", "Red", 20);

        JsonNode cart = data(postAs(user.token(), CART + "/items", item(v.getId(), 2)).andExpect(status().isOk()));

        assertThat(cart.get("itemCount").asInt()).isEqualTo(2);
        JsonNode line = cart.get("items").get(0);
        assertThat(line.get("variantId").asLong()).isEqualTo(v.getId());
        assertThat(line.get("productName").asText()).isEqualTo(product.getName());
        assertThat(line.get("slug").asText()).isEqualTo(product.getSlug());
        assertThat(line.get("imageUrl").asText()).isEqualTo("/placeholders/product-1.svg");
        assertThat(line.get("size").asText()).isEqualTo("M");
        assertThat(line.get("color").asText()).isEqualTo("Red");
        assertThat(line.get("quantity").asInt()).isEqualTo(2);
        assertThat(num(line.get("unitPrice"))).isEqualByComparingTo("1299.00");
        assertThat(num(line.get("lineTotal"))).isEqualByComparingTo("2598.00");
        assertThat(line.get("stockStatus").asText()).isEqualTo("IN_STOCK");
        assertThat(line.get("purchasable").asBoolean()).isTrue();
        JsonNode summary = cart.get("summary");
        assertThat(num(summary.get("subtotal"))).isEqualByComparingTo("2598.00");
        assertThat(num(summary.get("shipping"))).isEqualByComparingTo(expectedShipping(new BigDecimal("2598")));
        assertThat(num(summary.get("codFee"))).isEqualByComparingTo("0");
        assertThat(num(summary.get("total"))).isEqualByComparingTo(
                new BigDecimal("2598").add(expectedShipping(new BigDecimal("2598"))));
        assertThat(summary.get("hasIssues").asBoolean()).isFalse();

        // the cart persists: a second request sees the same lines
        JsonNode again = data(getAs(user.token(), CART).andExpect(status().isOk()));
        assertThat(again.get("items")).hasSize(1);
        assertThat(again.get("id").asLong()).isEqualTo(cart.get("id").asLong());
    }

    @Test
    void addingTheSameVariantAgainMergesQuantities() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("500", null), "M", "Red", 20);
        postAs(user.token(), CART + "/items", item(v.getId(), 1)).andExpect(status().isOk());
        JsonNode cart = data(postAs(user.token(), CART + "/items", item(v.getId(), 3)).andExpect(status().isOk()));
        assertThat(cart.get("items")).hasSize(1);
        assertThat(cart.get("items").get(0).get("quantity").asInt()).isEqualTo(4);
    }

    @Test
    void variantColourImageIsPreferredOverThePrimaryImage() throws Exception {
        TestUser user = testAuth.newCustomer();
        Product product = newProduct("500", null);
        newImage(product, "/placeholders/primary.svg", true);
        var redImage = newImage(product, "/placeholders/red.svg", false);
        redImage.setColor(colorRepository.findByNameIgnoreCase("Red").orElseThrow());
        imageRepository.saveAndFlush(redImage);
        ProductVariant red = newVariant(product, "M", "Red", 5);
        ProductVariant black = newVariant(product, "M", "Black", 5);
        postAs(user.token(), CART + "/items", item(red.getId(), 1)).andExpect(status().isOk());
        JsonNode cart = data(postAs(user.token(), CART + "/items", item(black.getId(), 1)).andExpect(status().isOk()));
        assertThat(cart.get("items").get(0).get("imageUrl").asText()).isEqualTo("/placeholders/red.svg");
        assertThat(cart.get("items").get(1).get("imageUrl").asText()).isEqualTo("/placeholders/primary.svg");
    }

    @Test
    void addRejectsUnknownInactiveUnavailableAndOutOfStockVariants() throws Exception {
        TestUser user = testAuth.newCustomer();
        postAs(user.token(), CART + "/items", item(999_999_999L, 1)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("VARIANT_NOT_FOUND"));

        ProductVariant inactive = newVariant(newProduct("500", null), "M", "Red", 5);
        inactive.setActive(false);
        variantRepository.saveAndFlush(inactive);
        postAs(user.token(), CART + "/items", item(inactive.getId(), 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_UNAVAILABLE"));

        ProductVariant draft = newVariant(newProduct("500", p -> p.setStatus(ProductStatus.DRAFT)), "M", "Red", 5);
        postAs(user.token(), CART + "/items", item(draft.getId(), 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_UNAVAILABLE"));

        ProductVariant none = newVariant(newProduct("500", null), "M", "Red", 0);
        postAs(user.token(), CART + "/items", item(none.getId(), 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("OUT_OF_STOCK"));
        assertThat(data(getAs(user.token(), CART)).get("items")).isEmpty();
    }

    @Test
    void addIsCappedByStockAndByTheMaximumPerItem() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant few = newVariant(newProduct("500", null), "M", "Red", 3);
        postAs(user.token(), CART + "/items", item(few.getId(), 3)).andExpect(status().isOk());
        postAs(user.token(), CART + "/items", item(few.getId(), 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INSUFFICIENT_STOCK"));

        int max = settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM);
        ProductVariant plenty = newVariant(newProduct("100", null), "M", "Red", 500);
        postAs(user.token(), CART + "/items", item(plenty.getId(), max + 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("MAX_QUANTITY_EXCEEDED"));
        postAs(user.token(), CART + "/items", item(plenty.getId(), max)).andExpect(status().isOk());
        postAs(user.token(), CART + "/items", item(plenty.getId(), 1)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("MAX_QUANTITY_EXCEEDED"));
    }

    @Test
    void requestValidationGives400WithFieldErrors() throws Exception {
        TestUser user = testAuth.newCustomer();
        postAs(user.token(), CART + "/items", Map.of("variantId", 1, "quantity", 0)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("quantity"));
        postAs(user.token(), CART + "/items", Map.of("quantity", 1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("variantId"));
        postAs(user.token(), CART + "/coupon", Map.of("code", " ")).andExpect(status().isBadRequest());
        ProductVariant v = newVariant(newProduct("500", null), "M", "Red", 5);
        JsonNode cart = data(postAs(user.token(), CART + "/items", item(v.getId(), 1)));
        long itemId = cart.get("items").get(0).get("id").asLong();
        patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", -2)).andExpect(status().isBadRequest());
        patchAs(user.token(), CART + "/items/" + itemId, Map.of()).andExpect(status().isBadRequest());
    }

    @Test
    void updateAndRemoveChangeOnlyTheOwnersLine() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("500", null), "M", "Red", 8);
        JsonNode cart = data(postAs(user.token(), CART + "/items", item(v.getId(), 2)));
        long itemId = cart.get("items").get(0).get("id").asLong();

        JsonNode up = data(patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", 5))
                .andExpect(status().isOk()));
        assertThat(up.get("items").get(0).get("quantity").asInt()).isEqualTo(5);
        assertThat(num(up.get("summary").get("subtotal"))).isEqualByComparingTo("2500.00");

        patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", 9)).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INSUFFICIENT_STOCK"));

        JsonNode down = data(patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", 1))
                .andExpect(status().isOk()));
        assertThat(down.get("items").get(0).get("quantity").asInt()).isEqualTo(1);

        JsonNode empty = data(deleteAs(user.token(), CART + "/items/" + itemId).andExpect(status().isOk()));
        assertThat(empty.get("items")).isEmpty();
        assertThat(empty.get("itemCount").asInt()).isZero();
    }

    @Test
    void anotherUserCannotModifyOrRemoveSomeoneElsesItem() throws Exception {
        TestUser alice = testAuth.newCustomer();
        TestUser bob = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("500", null), "M", "Red", 8);
        JsonNode cart = data(postAs(alice.token(), CART + "/items", item(v.getId(), 2)));
        long itemId = cart.get("items").get(0).get("id").asLong();

        patchAs(bob.token(), CART + "/items/" + itemId, Map.of("quantity", 7)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("CART_ITEM_NOT_FOUND"));
        deleteAs(bob.token(), CART + "/items/" + itemId).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("CART_ITEM_NOT_FOUND"));

        JsonNode aliceCart = data(getAs(alice.token(), CART));
        assertThat(aliceCart.get("items")).hasSize(1);
        assertThat(aliceCart.get("items").get(0).get("quantity").asInt()).isEqualTo(2);
        assertThat(data(getAs(bob.token(), CART)).get("items")).isEmpty();
    }

    @Test
    void stockDroppingAfterAddingShowsWarningsInTheCart() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("500", null), "M", "Red", 6);
        postAs(user.token(), CART + "/items", item(v.getId(), 4)).andExpect(status().isOk());
        Inventory inv = inventoryRepository.findByVariantId(v.getId()).orElseThrow();
        inv.setOnHand(1);
        inventoryRepository.saveAndFlush(inv);

        JsonNode cart = data(getAs(user.token(), CART).andExpect(status().isOk()));
        JsonNode line = cart.get("items").get(0);
        assertThat(line.get("warnings").get(0).get("code").asText()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(line.get("maxQuantity").asInt()).isEqualTo(1);
        assertThat(line.get("stockStatus").asText()).isEqualTo("LOW_STOCK");
        assertThat(cart.get("summary").get("hasIssues").asBoolean()).isTrue();

        inv.setOnHand(0);
        inventoryRepository.saveAndFlush(inv);
        assertThat(data(getAs(user.token(), CART)).get("items").get(0).get("stockStatus").asText())
                .isEqualTo("OUT_OF_STOCK");

        v.setActive(false);
        variantRepository.saveAndFlush(v);
        JsonNode unavailable = data(getAs(user.token(), CART)).get("items").get(0);
        assertThat(unavailable.get("stockStatus").asText()).isEqualTo("UNAVAILABLE");
        assertThat(unavailable.get("purchasable").asBoolean()).isFalse();
        assertThat(num(unavailable.get("lineTotal"))).isEqualByComparingTo("0");
    }

    @Test
    void couponCanBeAppliedRemovedAndNeverBreaksTheCartView() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("1000", null), "M", "Red", 20);
        postAs(user.token(), CART + "/items", item(v.getId(), 2)).andExpect(status().isOk());
        Coupon coupon = newCoupon(CouponType.PERCENT, "10", c -> c.setMinOrderAmount(new BigDecimal("1500")));

        postAs(user.token(), CART + "/coupon", Map.of("code", "NOPE" + random())).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("COUPON_NOT_FOUND"));

        JsonNode applied = data(postAs(user.token(), CART + "/coupon", Map.of("code", coupon.getCode().toLowerCase()))
                .andExpect(status().isOk()));
        JsonNode summary = applied.get("summary");
        assertThat(num(summary.get("discount"))).isEqualByComparingTo("200.00");
        assertThat(summary.get("coupon").get("code").asText()).isEqualTo(coupon.getCode());
        assertThat(summary.get("coupon").get("valid").asBoolean()).isTrue();
        assertThat(num(summary.get("total"))).isEqualByComparingTo(
                new BigDecimal("1800").add(expectedShipping(new BigDecimal("1800"))));

        // minimum order no longer met after removing a unit: the cart still loads, coupon reported invalid
        long itemId = applied.get("items").get(0).get("id").asLong();
        JsonNode lowered = data(patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", 1))
                .andExpect(status().isOk()));
        assertThat(lowered.get("summary").get("coupon").get("valid").asBoolean()).isFalse();
        assertThat(lowered.get("summary").get("coupon").get("reasonCode").asText()).isEqualTo("COUPON_MIN_ORDER");
        assertThat(num(lowered.get("summary").get("discount"))).isEqualByComparingTo("0");

        // expired coupon: GET must not fail
        patchAs(user.token(), CART + "/items/" + itemId, Map.of("quantity", 2)).andExpect(status().isOk());
        coupon.setExpiresAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        couponRepository.saveAndFlush(coupon);
        JsonNode expired = data(getAs(user.token(), CART).andExpect(status().isOk()));
        assertThat(expired.get("summary").get("coupon").get("reasonCode").asText()).isEqualTo("COUPON_EXPIRED");

        JsonNode removed = data(deleteAs(user.token(), CART + "/coupon").andExpect(status().isOk()));
        assertThat(removed.get("summary").has("coupon")).isFalse();
        assertThat(num(removed.get("summary").get("discount"))).isEqualByComparingTo("0");
    }

    @Test
    void couponBelowItsMinimumOrderCannotBeApplied() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant v = newVariant(newProduct("300", null), "M", "Red", 20);
        postAs(user.token(), CART + "/items", item(v.getId(), 1)).andExpect(status().isOk());
        Coupon coupon = newCoupon(CouponType.FIXED, "100", c -> c.setMinOrderAmount(new BigDecimal("500")));
        postAs(user.token(), CART + "/coupon", Map.of("code", coupon.getCode())).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("COUPON_MIN_ORDER"));
        assertThat(data(getAs(user.token(), CART)).get("summary").has("coupon")).isFalse();
    }

    // ---- merge ------------------------------------------------------------------------------------------

    @Test
    void mergeAddsGuestItemsIsIdempotentAndReportsSkippedOnes() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant a = newVariant(newProduct("500", null), "M", "Red", 20);
        ProductVariant b = newVariant(newProduct("700", null), "L", "Black", 20);
        ProductVariant soldOut = newVariant(newProduct("700", null), "L", "Black", 0);
        ProductVariant inactive = newVariant(newProduct("700", null), "L", "Black", 5);
        inactive.setActive(false);
        variantRepository.saveAndFlush(inactive);
        Map<String, Object> payload = Map.of("items", List.of(item(a.getId(), 2), item(b.getId(), 1),
                item(soldOut.getId(), 1), item(inactive.getId(), 1), item(999_999_999L, 1)));

        JsonNode first = data(postAs(user.token(), CART + "/merge", payload).andExpect(status().isOk()));
        assertThat(first.get("cart").get("items")).hasSize(2);
        assertThat(first.get("cart").get("itemCount").asInt()).isEqualTo(3);
        assertThat(first.get("merged")).hasSize(2);
        assertThat(first.get("skipped")).hasSize(3);
        List<String> reasons = first.get("skipped").findValuesAsText("reason");
        assertThat(reasons).containsExactlyInAnyOrder("OUT_OF_STOCK", "PRODUCT_UNAVAILABLE", "VARIANT_NOT_FOUND");

        // the very same payload again changes nothing
        JsonNode second = data(postAs(user.token(), CART + "/merge", payload).andExpect(status().isOk()));
        assertThat(second.get("cart").get("itemCount").asInt()).isEqualTo(3);
        assertThat(second.get("cart").get("items")).hasSize(2);
        assertThat(num(second.get("cart").get("summary").get("subtotal"))).isEqualByComparingTo("1700.00");
    }

    @Test
    void mergeKeepsTheLargerQuantityAndClampsToStockAndMaximum() throws Exception {
        TestUser user = testAuth.newCustomer();
        int max = settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM);
        ProductVariant existing = newVariant(newProduct("500", null), "M", "Red", 50);
        ProductVariant scarce = newVariant(newProduct("500", null), "M", "Red", 2);
        ProductVariant plenty = newVariant(newProduct("500", null), "M", "Red", 500);
        postAs(user.token(), CART + "/items", item(existing.getId(), 4)).andExpect(status().isOk());

        Map<String, Object> payload = Map.of("items", List.of(item(existing.getId(), 2), item(scarce.getId(), 7),
                item(plenty.getId(), max + 5)));
        JsonNode r = data(postAs(user.token(), CART + "/merge", payload).andExpect(status().isOk()));

        Map<Long, Integer> qty = new java.util.HashMap<>();
        for (JsonNode i : r.get("cart").get("items")) {
            qty.put(i.get("variantId").asLong(), i.get("quantity").asInt());
        }
        assertThat(qty.get(existing.getId())).as("existing larger than guest stays").isEqualTo(4);
        assertThat(qty.get(scarce.getId())).as("clamped to stock").isEqualTo(2);
        assertThat(qty.get(plenty.getId())).as("clamped to per-item maximum").isEqualTo(max);
        for (JsonNode m : r.get("merged")) {
            long id = m.get("variantId").asLong();
            if (id == scarce.getId()) {
                assertThat(m.get("reason").asText()).isEqualTo("INSUFFICIENT_STOCK");
            } else if (id == plenty.getId()) {
                assertThat(m.get("reason").asText()).isEqualTo("MAX_QUANTITY_EXCEEDED");
            } else {
                assertThat(m.has("reason")).isFalse();
            }
        }
    }

    @Test
    void mergeOfDuplicateGuestLinesUsesTheLargestAndEmptyMergeIsFine() throws Exception {
        TestUser user = testAuth.newCustomer();
        ProductVariant a = newVariant(newProduct("500", null), "M", "Red", 20);
        JsonNode r = data(postAs(user.token(), CART + "/merge",
                Map.of("items", List.of(item(a.getId(), 2), item(a.getId(), 3)))).andExpect(status().isOk()));
        assertThat(r.get("cart").get("items").get(0).get("quantity").asInt()).isEqualTo(3);

        JsonNode empty = data(postAs(user.token(), CART + "/merge", Map.of("items", List.of()))
                .andExpect(status().isOk()));
        assertThat(empty.get("merged")).isEmpty();
        assertThat(empty.get("skipped")).isEmpty();
        postAs(user.token(), CART + "/merge", Map.of()).andExpect(status().isBadRequest());
        postAs(user.token(), CART + "/merge", Map.of("items", List.of(item(a.getId(), 0))))
                .andExpect(status().isBadRequest());
    }
}
