package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.support.TestAuth.TestUser;

/**
 * NOT @Transactional: every request commits on its own, so a transaction wrongly marked rollback-only by a
 * swallowed coupon rule violation would surface here as a 500 (UnexpectedRollbackException).
 */
class CartCommitTest extends AbstractCartTest {

    private final List<Long> userIds = new ArrayList<>();
    private final List<Product> products = new ArrayList<>();
    private final List<Coupon> coupons = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        for (Long id : userIds) {
            cartRepository.findByUserId(id).ifPresent(cartRepository::delete); // items go with the DB cascade
        }
        cartRepository.flush();
        for (Coupon c : coupons) {
            couponRepository.deleteById(c.getId());
        }
        for (Product p : products) {
            p.setStatus(ProductStatus.ARCHIVED); // keep test products out of other tests' catalog listings
            productRepository.save(p);
        }
        userIds.clear();
        coupons.clear();
        products.clear();
    }

    @Test
    void anExpiredCouponNeverBreaksTheCommittedCartView() throws Exception {
        TestUser user = testAuth.newCustomer();
        userIds.add(user.id());
        Product product = newProduct("1000", null);
        products.add(product);
        ProductVariant v = newVariant(product, "M", "Red", 20);
        Coupon coupon = newCoupon(CouponType.PERCENT, "10", null);
        coupons.add(coupon);

        postAs(user.token(), "/api/v1/cart/items", item(v.getId(), 2)).andExpect(status().isOk());
        postAs(user.token(), "/api/v1/cart/coupon", Map.of("code", coupon.getCode())).andExpect(status().isOk());
        JsonNode ok = data(getAs(user.token(), "/api/v1/cart").andExpect(status().isOk()));
        assertThat(ok.get("summary").get("coupon").get("valid").asBoolean()).isTrue();
        assertThat(ok.get("summary").get("discount").decimalValue()).isEqualByComparingTo("200.00");

        coupon.setExpiresAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        couponRepository.saveAndFlush(coupon);

        JsonNode expired = data(getAs(user.token(), "/api/v1/cart").andExpect(status().isOk()));
        JsonNode info = expired.get("summary").get("coupon");
        assertThat(info.get("valid").asBoolean()).isFalse();
        assertThat(info.get("reasonCode").asText()).isEqualTo("COUPON_EXPIRED");
        assertThat(expired.get("summary").get("discount").decimalValue()).isEqualByComparingTo(BigDecimal.ZERO);

        // mutations of a cart holding a dead coupon also keep working, and the coupon can be removed
        postAs(user.token(), "/api/v1/cart/items", item(v.getId(), 1)).andExpect(status().isOk());
        JsonNode removed = data(deleteAs(user.token(), "/api/v1/cart/coupon").andExpect(status().isOk()));
        assertThat(removed.get("summary").has("coupon")).isFalse();
        assertThat(removed.get("itemCount").asInt()).isEqualTo(3);
    }
}
