package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.support.TestAuth.TestUser;

/** Admin coupon CRUD: authorization, validation, uniqueness, listing and the delete-with-usage rule. */
@Transactional
class AdminCouponApiTest extends AbstractCartTest {

    private static final String URL = "/api/v1/admin/coupons";

    private Map<String, Object> body(String code, String type, Object value) {
        Map<String, Object> m = new HashMap<>();
        m.put("code", code);
        m.put("type", type);
        m.put("value", value);
        return m;
    }

    @Test
    void anonymousIs401AndCustomerIs403ForEveryEndpoint() throws Exception {
        TestUser customer = testAuth.newCustomer();
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        getAs(customer.token(), URL).andExpect(status().isForbidden());
        getAs(customer.token(), URL + "/1").andExpect(status().isForbidden());
        postAs(customer.token(), URL, body("CUST" + random(), "FIXED", 50)).andExpect(status().isForbidden());
        putAs(customer.token(), URL + "/1", body("CUST" + random(), "FIXED", 50)).andExpect(status().isForbidden());
        patchAs(customer.token(), URL + "/1/enabled", Map.of("enabled", false)).andExpect(status().isForbidden());
        deleteAs(customer.token(), URL + "/1").andExpect(status().isForbidden());
    }

    @Test
    void adminCreatesNormalisesAndReadsACoupon() throws Exception {
        TestUser admin = testAuth.newAdmin();
        String code = "welcome" + random();
        Map<String, Object> req = body(code, "PERCENT", 15);
        req.put("description", "Welcome offer");
        req.put("maxDiscount", 300);
        req.put("minOrderAmount", 999);
        req.put("usageLimit", 100);
        req.put("perUserLimit", 1);
        req.put("startsAt", Instant.now().minus(1, ChronoUnit.DAYS).toString());
        req.put("expiresAt", Instant.now().plus(30, ChronoUnit.DAYS).toString());

        JsonNode created = data(postAs(admin.token(), URL, req).andExpect(status().isCreated()));
        assertThat(created.get("code").asText()).isEqualTo(code.toUpperCase());
        assertThat(created.get("type").asText()).isEqualTo("PERCENT");
        assertThat(created.get("value").decimalValue()).isEqualByComparingTo("15");
        assertThat(created.get("maxDiscount").decimalValue()).isEqualByComparingTo("300");
        assertThat(created.get("minOrderAmount").decimalValue()).isEqualByComparingTo("999");
        assertThat(created.get("usedCount").asInt()).isZero();
        assertThat(created.get("enabled").asBoolean()).isTrue();
        assertThat(created.get("status").asText()).isEqualTo("ACTIVE");

        JsonNode read = data(getAs(admin.token(), URL + "/" + created.get("id").asLong()).andExpect(status().isOk()));
        assertThat(read.get("code").asText()).isEqualTo(code.toUpperCase());
        // super admin inherits the admin role
        getAs(testAuth.superAdminToken(), URL).andExpect(status().isOk());
    }

    @Test
    void codeMustBeUniqueIgnoringCase() throws Exception {
        TestUser admin = testAuth.newAdmin();
        String code = "DUP" + random().toUpperCase();
        postAs(admin.token(), URL, body(code, "FIXED", 100)).andExpect(status().isCreated());
        postAs(admin.token(), URL, body(code.toLowerCase(), "FIXED", 100)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("COUPON_CODE_EXISTS"));
    }

    @Test
    void validationRules() throws Exception {
        TestUser admin = testAuth.newAdmin();
        // percent outside 1..100
        postAs(admin.token(), URL, body("PCT" + random(), "PERCENT", 0)).andExpect(status().isBadRequest());
        postAs(admin.token(), URL, body("PCT" + random(), "PERCENT", 0.5)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_COUPON_VALUE"));
        postAs(admin.token(), URL, body("PCT" + random(), "PERCENT", 100.01)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_COUPON_VALUE"));
        postAs(admin.token(), URL, body("PCT" + random(), "PERCENT", 100)).andExpect(status().isCreated());
        postAs(admin.token(), URL, body("PCT" + random(), "PERCENT", 1)).andExpect(status().isCreated());
        // fixed must be > 0
        postAs(admin.token(), URL, body("FIX" + random(), "FIXED", 0)).andExpect(status().isBadRequest());
        postAs(admin.token(), URL, body("FIX" + random(), "FIXED", -5)).andExpect(status().isBadRequest());
        postAs(admin.token(), URL, body("FIX" + random(), "FIXED", 5000)).andExpect(status().isCreated());
        // bad code characters, missing fields
        postAs(admin.token(), URL, body("has space", "FIXED", 10)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("code"));
        postAs(admin.token(), URL, body("AB", "FIXED", 10)).andExpect(status().isBadRequest());
        postAs(admin.token(), URL, Map.of("code", "NOTYPE" + random())).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        // expiry after start
        Map<String, Object> dates = body("DTE" + random(), "FIXED", 10);
        dates.put("startsAt", Instant.now().plus(2, ChronoUnit.DAYS).toString());
        dates.put("expiresAt", Instant.now().plus(1, ChronoUnit.DAYS).toString());
        postAs(admin.token(), URL, dates).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_COUPON_DATES"));
        // limits >= 1, min order >= 0
        Map<String, Object> limits = body("LIM" + random(), "FIXED", 10);
        limits.put("usageLimit", 0);
        postAs(admin.token(), URL, limits).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("usageLimit"));
        limits.put("usageLimit", 5);
        limits.put("perUserLimit", 0);
        postAs(admin.token(), URL, limits).andExpect(status().isBadRequest());
        limits.put("perUserLimit", 1);
        limits.put("minOrderAmount", -1);
        postAs(admin.token(), URL, limits).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("minOrderAmount"));
    }

    @Test
    void updateKeepsUsageAndChecksUniquenessAgainstOthers() throws Exception {
        TestUser admin = testAuth.newAdmin();
        JsonNode a = data(postAs(admin.token(), URL, body("UPA" + random().toUpperCase(), "FIXED", 100))
                .andExpect(status().isCreated()));
        JsonNode b = data(postAs(admin.token(), URL, body("UPB" + random().toUpperCase(), "FIXED", 100))
                .andExpect(status().isCreated()));

        Map<String, Object> change = body(a.get("code").asText(), "PERCENT", 20);
        change.put("maxDiscount", 150);
        change.put("enabled", false);
        JsonNode updated = data(putAs(admin.token(), URL + "/" + a.get("id").asLong(), change)
                .andExpect(status().isOk()));
        assertThat(updated.get("type").asText()).isEqualTo("PERCENT");
        assertThat(updated.get("value").decimalValue()).isEqualByComparingTo("20");
        assertThat(updated.get("enabled").asBoolean()).isFalse();
        assertThat(updated.get("status").asText()).isEqualTo("DISABLED");

        putAs(admin.token(), URL + "/" + b.get("id").asLong(), body(a.get("code").asText(), "FIXED", 10))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("COUPON_CODE_EXISTS"));
        putAs(admin.token(), URL + "/999999999", body("NOPE" + random(), "FIXED", 10)).andExpect(status().isNotFound());
    }

    @Test
    void enabledFlagCanBeToggled() throws Exception {
        TestUser admin = testAuth.newAdmin();
        JsonNode c = data(postAs(admin.token(), URL, body("TGL" + random().toUpperCase(), "FIXED", 100))
                .andExpect(status().isCreated()));
        long id = c.get("id").asLong();
        JsonNode off = data(patchAs(admin.token(), URL + "/" + id + "/enabled", Map.of("enabled", false))
                .andExpect(status().isOk()));
        assertThat(off.get("enabled").asBoolean()).isFalse();
        assertThat(couponRepository.findById(id).orElseThrow().isActive()).isFalse();
        JsonNode on = data(patchAs(admin.token(), URL + "/" + id + "/enabled", Map.of("enabled", true))
                .andExpect(status().isOk()));
        assertThat(on.get("enabled").asBoolean()).isTrue();
        patchAs(admin.token(), URL + "/" + id + "/enabled", Map.of()).andExpect(status().isBadRequest());
        patchAs(admin.token(), URL + "/999999999/enabled", Map.of("enabled", true)).andExpect(status().isNotFound());
    }

    @Test
    void listShowsUsageCountsSupportsSearchAndPaging() throws Exception {
        TestUser admin = testAuth.newAdmin();
        String tag = random().toUpperCase();
        Coupon used = newCoupon(CouponType.FIXED, "100", c -> {
            c.setCode("LST" + tag + "A");
            c.setDescription("list test used");
            c.setUsageLimit(10);
            c.setUsedCount(3);
        });
        newCoupon(CouponType.FIXED, "100", c -> {
            c.setCode("LST" + tag + "B");
            c.setActive(false);
        });
        newCoupon(CouponType.PERCENT, "10", c -> c.setCode("LST" + tag + "C"));

        JsonNode all = data(getAs(admin.token(), URL + "?q=lst" + tag.toLowerCase() + "&size=2")
                .andExpect(status().isOk()));
        assertThat(all.get("totalItems").asLong()).isEqualTo(3);
        assertThat(all.get("items")).hasSize(2);
        assertThat(all.get("totalPages").asInt()).isEqualTo(2);
        assertThat(all.get("size").asInt()).isEqualTo(2);

        JsonNode enabledOnly = data(getAs(admin.token(), URL + "?q=LST" + tag + "&enabled=true&size=50"));
        assertThat(enabledOnly.get("totalItems").asLong()).isEqualTo(2);
        JsonNode disabledOnly = data(getAs(admin.token(), URL + "?q=LST" + tag + "&enabled=false&size=50"));
        assertThat(disabledOnly.get("totalItems").asLong()).isEqualTo(1);
        assertThat(disabledOnly.get("items").get(0).get("code").asText()).isEqualTo("LST" + tag + "B");

        JsonNode byDescription = data(getAs(admin.token(), URL + "?q=used&size=100"));
        boolean found = false;
        for (JsonNode n : byDescription.get("items")) {
            if (n.get("id").asLong() == used.getId()) {
                found = true;
                assertThat(n.get("usedCount").asInt()).isEqualTo(3);
                assertThat(n.get("usageLimit").asInt()).isEqualTo(10);
            }
        }
        assertThat(found).isTrue();
    }

    @Test
    void couponWithUsageCannotBeDeletedButUnusedOneCan() throws Exception {
        TestUser admin = testAuth.newAdmin();
        TestUser buyer = testAuth.newCustomer();
        Coupon used = newCoupon(CouponType.FIXED, "100", c -> c.setUsedCount(1));
        deleteAs(admin.token(), URL + "/" + used.getId()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("COUPON_IN_USE"));
        assertThat(couponRepository.existsById(used.getId())).isTrue();

        Coupon unused = newCoupon(CouponType.FIXED, "100", null);
        deleteAs(admin.token(), URL + "/" + unused.getId()).andExpect(status().isOk());
        assertThat(couponRepository.existsById(unused.getId())).isFalse();
        deleteAs(admin.token(), URL + "/" + unused.getId()).andExpect(status().isNotFound());

        // usage row present although used_count was reset: still protected
        Coupon withRow = newCoupon(CouponType.FIXED, "100", null);
        var usage = new com.maandhaga.entity.CouponUsage();
        usage.setCoupon(withRow);
        usage.setUser(userRepository.getReferenceById(buyer.id()));
        usage.setOrder(newOrder(buyer.id()));
        usage.setDiscountAmount(new java.math.BigDecimal("100.00"));
        couponUsageRepository.saveAndFlush(usage);
        deleteAs(admin.token(), URL + "/" + withRow.getId()).andExpect(status().isConflict());
    }
}
