package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Address;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.CouponUsageRepository;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.service.MailService;
import com.maandhaga.service.impl.OrderNotifier;
import com.maandhaga.support.TestAuth.TestUser;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.util.ReflectionTestUtils;

class CheckoutApiTest extends AbstractOrderTest {

    @Autowired CouponUsageRepository couponUsageRepository;
    @Autowired PaymentRepository paymentRepository;
    @Autowired OrderNotifier orderNotifier;

    private static BigDecimal money(JsonNode n) {
        return new BigDecimal(n.asText());
    }

    private long orderCount(TestUser user) {
        return orderRepository.countByUserId(user.id());
    }

    // ---- happy path ---------------------------------------------------------------------------------------

    @Test
    void checkoutPlacesACodOrderAndSnapshotsEverything() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);

        JsonNode order = placeOrder(shopper);

        assertThat(order.get("orderNumber").asText()).matches("^MD-\\d{8}-\\d{5}$");
        assertThat(order.get("status").asText()).isEqualTo("PLACED");
        assertThat(order.get("paymentMethod").asText()).isEqualTo("COD");
        assertThat(order.get("paymentStatus").asText()).isEqualTo("COD_PENDING");
        assertThat(money(order.get("subtotal"))).isEqualByComparingTo("1000.00");
        assertThat(money(order.get("shipping"))).isEqualByComparingTo("99.00");
        assertThat(money(order.get("codFee"))).isEqualByComparingTo("49.00");
        assertThat(money(order.get("discount"))).isEqualByComparingTo("0.00");
        assertThat(money(order.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        assertThat(order.get("itemCount").asInt()).isEqualTo(1);
        assertThat(order.get("canCancel").asBoolean()).isTrue();

        JsonNode item = order.get("items").get(0);
        assertThat(item.get("variantId").asLong()).isEqualTo(variant.getId());
        assertThat(item.get("sku").asText()).isEqualTo(variant.getSku());
        assertThat(item.get("size").asText()).isEqualTo("M");
        assertThat(item.get("color").asText()).isEqualTo("Red");
        assertThat(money(item.get("unitPrice"))).isEqualByComparingTo("1000.00");
        assertThat(money(item.get("lineTotal"))).isEqualByComparingTo("1000.00");

        JsonNode address = order.get("shippingAddress");
        assertThat(address.get("fullName").asText()).isEqualTo("Asha Rao");
        assertThat(address.get("pincode").asText()).isEqualTo("600001");
        assertThat(order.get("customerEmail").asText()).isEqualTo(shopper.user().email());

        // stock sold, cart emptied
        assertThat(onHand(variant.getId())).isEqualTo(4);
        JsonNode cart = data(getAs(shopper.token(), "/api/v1/cart").andExpect(status().isOk()));
        assertThat(cart.get("itemCount").asInt()).isZero();

        // payment row and history row
        Long orderId = order.get("id").asLong();
        assertThat(paymentRepository.findFirstByOrderIdOrderByIdDesc(orderId)).hasValueSatisfying(p -> {
            assertThat(p.getProvider().name()).isEqualTo("COD");
            assertThat(p.getStatus().name()).isEqualTo("COD_PENDING");
            assertThat(p.getAmount()).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        });
        JsonNode tracking = data(getAs(shopper.token(), "/api/v1/orders/" + order.get("orderNumber").asText()
                + "/tracking").andExpect(status().isOk()));
        assertThat(tracking.get("history")).hasSize(1);
        assertThat(tracking.get("history").get(0).get("toStatus").asText()).isEqualTo("PLACED");
        assertThat(tracking.get("history").get(0).has("fromStatus")).isFalse();
    }

    @Test
    void freeShippingAppliesAtTheThresholdForTwoUnits() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 2);
        JsonNode order = placeOrder(shopper);
        assertThat(money(order.get("subtotal"))).isEqualByComparingTo("2000.00");
        assertThat(money(order.get("shipping"))).isEqualByComparingTo("0.00");
        assertThat(money(order.get("total"))).isEqualByComparingTo("2049.00");
    }

    @Test
    void anonymousCannotCheckOut() throws Exception {
        mvc.perform(post("/api/v1/checkout").contentType("application/json").content("{\"addressId\":1}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/checkout/quote").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
    }

    // ---- quote --------------------------------------------------------------------------------------------

    @Test
    void quoteReturnsServerComputedTotalsAndPaymentOptions() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote",
                Map.of("addressId", shopper.addressId(), "paymentMethod", "COD")).andExpect(status().isOk()));
        assertThat(money(quote.get("subtotal"))).isEqualByComparingTo("1000.00");
        assertThat(money(quote.get("shipping"))).isEqualByComparingTo("99.00");
        assertThat(money(quote.get("codFee"))).isEqualByComparingTo("49.00");
        assertThat(money(quote.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        assertThat(quote.get("canPlaceOrder").asBoolean()).isTrue();
        assertThat(quote.get("blockers")).isEmpty();
        assertThat(quote.get("paymentOptions")).hasSize(1); // ONLINE is not offered while disabled
        assertThat(quote.get("paymentOptions").get(0).get("method").asText()).isEqualTo("COD");
        assertThat(quote.get("paymentOptions").get(0).get("available").asBoolean()).isTrue();
        assertThat(quote.get("items").get(0).get("quantity").asInt()).isEqualTo(1);
        assertThat(onHand(variantIdOf(quote))).isEqualTo(5); // a quote reserves nothing
    }

    private static long variantIdOf(JsonNode quote) {
        return quote.get("items").get(0).get("variantId").asLong();
    }

    @Test
    void quoteWithoutBodyOrAddressPricesTheCartWithCod() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote", null).andExpect(status().isOk()));
        assertThat(quote.get("paymentMethod").asText()).isEqualTo("COD");
        assertThat(money(quote.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);
    }

    @Test
    void quoteOfAnEmptyCartListsTheBlockerInsteadOfFailing() throws Exception {
        TestUser user = newCustomer();
        JsonNode quote = data(postAs(user.token(), "/api/v1/checkout/quote", Map.of()).andExpect(status().isOk()));
        assertThat(quote.get("canPlaceOrder").asBoolean()).isFalse();
        assertThat(quote.get("blockers").get(0).get("code").asText()).isEqualTo("CART_EMPTY");
        assertThat(money(quote.get("total"))).isEqualByComparingTo("0.00");
    }

    @Test
    void quoteWithOnlinePaymentIsBlockedWhileOnlinePaymentsAreDisabled() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote",
                Map.of("paymentMethod", "ONLINE")).andExpect(status().isOk()));
        assertThat(quote.get("canPlaceOrder").asBoolean()).isFalse();
        assertThat(quote.get("blockers").get(0).get("code").asText()).isEqualTo("ONLINE_PAYMENTS_DISABLED");
        assertThat(money(quote.get("codFee"))).isEqualByComparingTo("0.00"); // no COD fee for another method
    }

    @Test
    void quoteForAnotherUsersAddressIsNotFound() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        Address foreign = newAddress(newCustomer().id());
        postAs(shopper.token(), "/api/v1/checkout/quote", Map.of("addressId", foreign.getId()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("ADDRESS_NOT_FOUND"));
    }

    // ---- tampering ----------------------------------------------------------------------------------------

    @Test
    void pricingCannotBeInfluencedByTheRequestBody() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);

        Map<String, Object> forged = new LinkedHashMap<>();
        forged.put("addressId", shopper.addressId());
        forged.put("paymentMethod", "COD");
        forged.put("total", 1);
        forged.put("totalAmount", 1);
        forged.put("subtotal", 1);
        forged.put("unitPrice", 1);
        forged.put("discount", 999);
        forged.put("shipping", 0);
        forged.put("codFee", 0);
        forged.put("couponCode", "FREEEVERYTHING");
        forged.put("items", List.of(Map.of("variantId", variant.getId(), "quantity", 1, "unitPrice", 1, "price", 1)));

        JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote", forged).andExpect(status().isOk()));
        assertThat(money(quote.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);

        JsonNode order = data(postAs(shopper.token(), "/api/v1/checkout", forged).andExpect(status().isCreated()));
        assertThat(money(order.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        assertThat(money(order.get("subtotal"))).isEqualByComparingTo("1000.00");
        assertThat(money(order.get("discount"))).isEqualByComparingTo("0.00");
        assertThat(order.has("couponCode")).isFalse();
        assertThat(money(order.get("items").get(0).get("unitPrice"))).isEqualByComparingTo("1000.00");
        assertThat(order.get("items")).hasSize(1);
    }

    @Test
    void theOrderKeepsItsPriceAndAddressWhenTheCatalogOrTheAddressLaterChange() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        JsonNode order = placeOrder(shopper);

        Product product = productRepository.findById(variant.getProduct().getId()).orElseThrow();
        product.setSalePrice(new BigDecimal("1.00"));
        productRepository.saveAndFlush(product);
        Address address = addressRepository.findById(shopper.addressId()).orElseThrow();
        address.setLine1("Somewhere else");
        addressRepository.saveAndFlush(address);

        JsonNode again = data(getAs(shopper.token(), "/api/v1/orders/" + order.get("orderNumber").asText())
                .andExpect(status().isOk()));
        assertThat(money(again.get("total"))).isEqualByComparingTo(TOTAL_FOR_1000_COD);
        assertThat(money(again.get("items").get(0).get("unitPrice"))).isEqualByComparingTo("1000.00");
        assertThat(again.get("shippingAddress").get("line1").asText()).isEqualTo("12 MG Road");
    }

    // ---- validation of the cart -----------------------------------------------------------------------------

    @Test
    void emptyCartIsRejected() throws Exception {
        TestUser user = newCustomer();
        Address address = newAddress(user.id());
        checkout(user.token(), address.getId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CART_EMPTY"));
        assertThat(orderCount(user)).isZero();
    }

    @Test
    void outOfStockIsRejectedAndNothingChanges() throws Exception {
        ProductVariant variant = newVariant(1);
        Shopper shopper = shopperWithCart(variant, 1);
        Inventory inv = inventoryRepository.findByVariantId(variant.getId()).orElseThrow();
        inv.setOnHand(0); // sold out after the item went into the cart
        inventoryRepository.saveAndFlush(inv);

        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("OUT_OF_STOCK"));
        assertThat(orderCount(shopper.user())).isZero();
        assertThat(onHand(variant.getId())).isZero();
        // the cart is kept so the customer can fix it
        assertThat(data(getAs(shopper.token(), "/api/v1/cart")).get("itemCount").asInt()).isEqualTo(1);
    }

    @Test
    void insufficientStockIsRejected() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 3);
        Inventory inv = inventoryRepository.findByVariantId(variant.getId()).orElseThrow();
        inv.setOnHand(2);
        inventoryRepository.saveAndFlush(inv);
        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INSUFFICIENT_STOCK"));
        assertThat(onHand(variant.getId())).isEqualTo(2);
        assertThat(orderCount(shopper.user())).isZero();
    }

    @Test
    void inactiveProductIsRejected() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        Product product = productRepository.findById(variant.getProduct().getId()).orElseThrow();
        product.setStatus(ProductStatus.ARCHIVED);
        productRepository.saveAndFlush(product);

        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_UNAVAILABLE"));
        assertThat(orderCount(shopper.user())).isZero();
        assertThat(onHand(variant.getId())).isEqualTo(5);
    }

    @Test
    void inactiveVariantIsRejected() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        ProductVariant v = variantRepository.findById(variant.getId()).orElseThrow();
        v.setActive(false);
        variantRepository.saveAndFlush(v);
        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_UNAVAILABLE"));
    }

    @Test
    void quantityAboveTheConfiguredMaximumIsRejected() throws Exception {
        ProductVariant variant = newVariant(20);
        Shopper shopper = shopperWithCart(variant, 3);
        withSetting("checkout.maxQtyPerItem", "2", () ->
                checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                        .andExpect(jsonPath("$.error.code").value("MAX_QUANTITY_EXCEEDED")));
        assertThat(onHand(variant.getId())).isEqualTo(20);
    }

    // ---- payment rules ------------------------------------------------------------------------------------

    @Test
    void codLimitIsEnforcedAgainstTheTotalIncludingFees() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);

        withSetting("cod.maxOrderAmount", "1000", () -> {
            checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error.code").value("COD_LIMIT_EXCEEDED"));
            JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote", Map.of())
                    .andExpect(status().isOk()));
            assertThat(quote.get("canPlaceOrder").asBoolean()).isFalse();
            assertThat(quote.get("blockers").get(0).get("code").asText()).isEqualTo("COD_LIMIT_EXCEEDED");
            assertThat(quote.get("paymentOptions").get(0).get("available").asBoolean()).isFalse();
        });
        assertThat(orderCount(shopper.user())).isZero();
        assertThat(onHand(variant.getId())).isEqualTo(5);

        // exactly at the limit is fine (total 1148.00)
        withSetting("cod.maxOrderAmount", "1148", () ->
                checkout(shopper.token(), shopper.addressId()).andExpect(status().isCreated()));
        assertThat(orderCount(shopper.user())).isEqualTo(1);
    }

    @Test
    void codCanBeSwitchedOff() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        withSetting("cod.enabled", "false", () ->
                checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                        .andExpect(jsonPath("$.error.code").value("COD_DISABLED")));
        assertThat(orderCount(shopper.user())).isZero();
    }

    @Test
    void onlinePaymentIsRejectedWithAClearCodeWhileDisabled() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        postAs(shopper.token(), "/api/v1/checkout",
                Map.of("addressId", shopper.addressId(), "paymentMethod", "ONLINE"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("ONLINE_PAYMENTS_DISABLED"));
        assertThat(orderCount(shopper.user())).isZero();
    }

    @Test
    void onlinePaymentEnabledWithoutAGatewayAdapterIsUnavailable() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        withSetting("payments.online.enabled", "true", () ->
                postAs(shopper.token(), "/api/v1/checkout",
                        Map.of("addressId", shopper.addressId(), "paymentMethod", "ONLINE"))
                        .andExpect(status().isUnprocessableEntity())
                        .andExpect(jsonPath("$.error.code").value("PAYMENT_METHOD_UNAVAILABLE")));
        assertThat(orderCount(shopper.user())).isZero();
    }

    // ---- address ------------------------------------------------------------------------------------------

    @Test
    void anotherUsersAddressIsNotFoundAndMissingAddressIsAValidationError() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        Address foreign = newAddress(newCustomer().id());
        checkout(shopper.token(), foreign.getId()).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("ADDRESS_NOT_FOUND"));
        postAs(shopper.token(), "/api/v1/checkout", Map.of("paymentMethod", "COD"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        assertThat(orderCount(shopper.user())).isZero();
    }

    // ---- coupons ------------------------------------------------------------------------------------------

    @Test
    void couponIsRedeemedOnceAndClearedFromTheCart() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        Coupon coupon = newCoupon(CouponType.PERCENT, "10", c -> c.setUsageLimit(5));
        postAs(shopper.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());

        JsonNode order = placeOrder(shopper);

        assertThat(money(order.get("discount"))).isEqualByComparingTo("100.00");
        assertThat(money(order.get("total"))).isEqualByComparingTo("1048.00"); // 900 + 99 + 49
        assertThat(order.get("couponCode").asText()).isEqualTo(coupon.getCode());
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isEqualTo(1);
        assertThat(couponUsageRepository.findByOrderId(order.get("id").asLong())).hasValueSatisfying(u ->
                assertThat(u.getDiscountAmount()).isEqualByComparingTo("100.00"));
        JsonNode cart = data(getAs(shopper.token(), "/api/v1/cart"));
        assertThat(cart.get("summary").has("coupon")).isFalse();
    }

    @Test
    void anUnusableCouponBlocksCheckoutButNotTheQuote() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        Coupon coupon = newCoupon(CouponType.FIXED, "100", null);
        postAs(shopper.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());
        Coupon fresh = couponRepository.findById(coupon.getId()).orElseThrow();
        fresh.setExpiresAt(Instant.now().minus(1, ChronoUnit.HOURS)); // expired after it was applied
        couponRepository.saveAndFlush(fresh);

        JsonNode quote = data(postAs(shopper.token(), "/api/v1/checkout/quote", Map.of()).andExpect(status().isOk()));
        assertThat(quote.get("canPlaceOrder").asBoolean()).isFalse();
        assertThat(quote.get("coupon").get("valid").asBoolean()).isFalse();
        assertThat(quote.get("blockers").get(0).get("code").asText()).isEqualTo("COUPON_EXPIRED");
        assertThat(money(quote.get("discount"))).isEqualByComparingTo("0.00");

        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("COUPON_EXPIRED"));
        assertThat(orderCount(shopper.user())).isZero();
        assertThat(onHand(variant.getId())).isEqualTo(5);
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isZero();
    }

    @Test
    void aFailedCheckoutDoesNotConsumeTheCoupon() throws Exception {
        ProductVariant variant = newVariant(1);
        Shopper shopper = shopperWithCart(variant, 1);
        Coupon coupon = newCoupon(CouponType.FIXED, "100", c -> c.setUsageLimit(3));
        postAs(shopper.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());
        Inventory inv = inventoryRepository.findByVariantId(variant.getId()).orElseThrow();
        inv.setOnHand(0);
        inventoryRepository.saveAndFlush(inv);

        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity());
        assertThat(couponRepository.findById(coupon.getId()).orElseThrow().getUsedCount()).isZero();
        assertThat(couponUsageRepository.countByCouponIdAndUserId(coupon.getId(), shopper.user().id())).isZero();
    }

    // ---- e-mail -------------------------------------------------------------------------------------------

    @Test
    void aFailingMailServiceDoesNotFailTheCheckout() throws Exception {
        MailService throwing = mock(MailService.class);
        doThrow(new IllegalStateException("smtp down")).when(throwing).sendOrderConfirmation(any());
        MailService original = (MailService) ReflectionTestUtils.getField(orderNotifier, "mailService");
        ReflectionTestUtils.setField(orderNotifier, "mailService", throwing);
        try {
            ProductVariant variant = newVariant(5);
            Shopper shopper = shopperWithCart(variant, 1);
            JsonNode order = placeOrder(shopper); // 201 although the confirmation mail blew up after the commit
            verify(throwing).sendOrderConfirmation(any());
            assertThat(order.get("status").asText()).isEqualTo("PLACED");
            assertThat(onHand(variant.getId())).isEqualTo(4);
            assertThat(orderCount(shopper.user())).isEqualTo(1);
        } finally {
            ReflectionTestUtils.setField(orderNotifier, "mailService", original);
        }
    }

    // ---- idempotency --------------------------------------------------------------------------------------

    @Test
    void sameIdempotencyKeyReturnsTheSameOrderInsteadOfCreatingASecond() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper shopper = shopperWithCart(variant, 1);
        String key = "key-" + random();

        var first = checkoutWithKey(shopper.token(), shopper.addressId(), key).andExpect(status().isCreated());
        var second = checkoutWithKey(shopper.token(), shopper.addressId(), key).andExpect(status().isOk());

        JsonNode a = data(first);
        JsonNode b = data(second);
        assertThat(b.get("orderNumber").asText()).isEqualTo(a.get("orderNumber").asText());
        assertThat(b.get("id").asLong()).isEqualTo(a.get("id").asLong());
        assertThat(orderCount(shopper.user())).isEqualTo(1);
        assertThat(onHand(variant.getId())).isEqualTo(4); // sold once
    }

    @Test
    void withoutAKeyASecondSubmitFindsTheCartEmpty() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        checkout(shopper.token(), shopper.addressId()).andExpect(status().isCreated());
        checkout(shopper.token(), shopper.addressId()).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CART_EMPTY"));
        assertThat(orderCount(shopper.user())).isEqualTo(1);
    }

    @Test
    void idempotencyKeysAreScopedPerUser() throws Exception {
        ProductVariant variant = newVariant(5);
        Shopper one = shopperWithCart(variant, 1);
        Shopper two = shopperWithCart(variant, 1);
        String key = "shared-" + random();
        JsonNode a = data(checkoutWithKey(one.token(), one.addressId(), key).andExpect(status().isCreated()));
        JsonNode b = data(checkoutWithKey(two.token(), two.addressId(), key).andExpect(status().isCreated()));
        assertThat(a.get("orderNumber").asText()).isNotEqualTo(b.get("orderNumber").asText());
        assertThat(onHand(variant.getId())).isEqualTo(3);
    }

    @Test
    void aMalformedIdempotencyKeyIsRejected() throws Exception {
        Shopper shopper = shopperWithCart(newVariant(5), 1);
        checkoutWithKey(shopper.token(), shopper.addressId(), "bad key with spaces!")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_IDEMPOTENCY_KEY"));
        assertThat(orderCount(shopper.user())).isZero();
    }
}
