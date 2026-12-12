package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;

import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.ProductStatus;

/** Database-level guarantees: unique keys and CHECK constraints reject bad data no matter which code writes it. */
class ConstraintsTest extends AbstractSchemaTest {

    /**
     * PostgreSQL aborts the whole transaction after a failed statement (MySQL did not), and these tests run inside
     * one rolled-back transaction and keep going afterwards. The rejected statement therefore runs in a savepoint
     * that is rolled back, which leaves the surrounding transaction usable.
     */
    private void assertRejectedBy(Runnable action, String constraintName) {
        jdbc.execute("SAVEPOINT expect_rejection");
        try {
            assertThatThrownBy(action::run)
                    .isInstanceOf(DataAccessException.class)
                    .hasStackTraceContaining(constraintName);
        } finally {
            jdbc.execute("ROLLBACK TO SAVEPOINT expect_rejection");
        }
    }

    @Test
    void duplicateEmailIsRejected() {
        User first = newUser();
        User dup = new User();
        dup.setName("Dup");
        dup.setEmail(first.getEmail());
        dup.setPasswordHash("x");
        assertThatThrownBy(() -> userRepository.saveAndFlush(dup)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void duplicateEmailIsRejectedCaseInsensitively() {
        User first = newUser();
        assertRejectedBy(() -> jdbc.update("insert into users (name, email, password_hash) values ('x', ?, 'x')",
                first.getEmail().toUpperCase()), "uq_users_email");
    }

    @Test
    void negativeOnHandIsRejectedByCheck() {
        ProductVariant v = newVariant(newProduct(), "M", "Black");
        newInventory(v, 5, 0);
        assertRejectedBy(() -> jdbc.update("update inventory set on_hand = -1 where variant_id = ?", v.getId()), "ck_inventory_stock");
    }

    @Test
    void negativeStockOnInsertIsRejectedByCheck() {
        ProductVariant v = newVariant(newProduct(), "L", "Black");
        assertRejectedBy(() -> jdbc.update("insert into inventory (variant_id, on_hand, reserved) values (?, -3, 0)", v.getId()),
                "ck_inventory_stock");
    }

    @Test
    void reservedAboveOnHandIsRejectedByCheck() {
        ProductVariant v = newVariant(newProduct(), "S", "Black");
        newInventory(v, 2, 0);
        assertRejectedBy(() -> jdbc.update("update inventory set reserved = 3 where variant_id = ?", v.getId()), "ck_inventory_stock");
    }

    @Test
    void duplicateInventoryRowPerVariantIsRejected() {
        ProductVariant v = newVariant(newProduct(), "XL", "Black");
        newInventory(v, 1, 0);
        assertThatThrownBy(() -> newInventory(v, 2, 0)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void salePriceAboveMrpIsRejectedOnInsert() {
        assertThatThrownBy(() -> newProduct("1500.00", "1000.00", ProductStatus.DRAFT))
                .isInstanceOf(DataAccessException.class)
                .hasStackTraceContaining("ck_products_sale_price");
    }

    @Test
    void salePriceAboveMrpIsRejectedOnUpdate() {
        Product p = newProduct("500.00", "800.00", ProductStatus.DRAFT);
        assertRejectedBy(() -> jdbc.update("update products set sale_price = 801.00 where id = ?", p.getId()), "ck_products_sale_price");
        // equal price is allowed
        jdbc.update("update products set sale_price = mrp where id = ?", p.getId());
        assertThat(jdbc.queryForObject("select sale_price from products where id = ?", BigDecimal.class, p.getId()))
                .isEqualByComparingTo("800.00");
    }

    @Test
    void duplicateVariantCombinationIsRejected() {
        Product p = newProduct();
        newVariant(p, "M", "Maroon");
        assertThatThrownBy(() -> newVariant(p, "M", "Maroon")).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void sameSizeInAnotherColourIsAllowed() {
        Product p = newProduct();
        newVariant(p, "M", "Maroon");
        newVariant(p, "M", "Navy");
        assertThat(variantRepository.countByProductId(p.getId())).isEqualTo(2);
    }

    @Test
    void duplicateSkuAndSlugAreRejected() {
        Product p = newProduct();
        ProductVariant v = newVariant(p, "M", "Teal");
        assertRejectedBy(() -> jdbc.update("insert into product_variants (product_id, size_id, color_id, sku) values (?, ?, ?, ?)",
                p.getId(), size("L").getId(), color("Teal").getId(), v.getSku()), "uq_product_variants_sku");
        Product other = newProduct();
        assertRejectedBy(() -> jdbc.update("update products set slug = ? where id = ?", p.getSlug(), other.getId()), "uq_products_slug");
    }

    @Test
    void reviewRatingMustBeBetweenOneAndFive() {
        User u = newUser();
        Product p = newProduct();
        assertRejectedBy(() -> jdbc.update("insert into reviews (product_id, user_id, rating) values (?, ?, 6)", p.getId(), u.getId()),
                "ck_reviews_rating");
        assertRejectedBy(() -> jdbc.update("insert into reviews (product_id, user_id, rating) values (?, ?, 0)", p.getId(), u.getId()),
                "ck_reviews_rating");
    }

    @Test
    void oneReviewPerUserAndProduct() {
        User u = newUser();
        Product p = newProduct();
        jdbc.update("insert into reviews (product_id, user_id, rating) values (?, ?, 5)", p.getId(), u.getId());
        assertThatThrownBy(() -> jdbc.update("insert into reviews (product_id, user_id, rating) values (?, ?, 4)", p.getId(), u.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void cartQuantityMustBePositive() {
        User u = newUser();
        ProductVariant v = newVariant(newProduct(), "M", "Pink");
        jdbc.update("insert into carts (user_id) values (?)", u.getId());
        Long cartId = jdbc.queryForObject("select id from carts where user_id = ?", Long.class, u.getId());
        assertRejectedBy(() -> jdbc.update("insert into cart_items (cart_id, variant_id, quantity) values (?, ?, 0)", cartId, v.getId()),
                "ck_cart_items_quantity");
        jdbc.update("insert into cart_items (cart_id, variant_id, quantity) values (?, ?, 2)", cartId, v.getId());
        assertThatThrownBy(() -> jdbc.update("insert into cart_items (cart_id, variant_id, quantity) values (?, ?, 1)", cartId, v.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void percentCouponAbove100IsRejectedAndCodeIsUnique() {
        assertRejectedBy(() -> jdbc.update("insert into coupons (code, type, value) values (?, 'PERCENT', 150)", unique("C")), "ck_coupons_value");
        String code = unique("DUP");
        jdbc.update("insert into coupons (code, type, value) values (?, 'FIXED', 100)", code);
        assertThatThrownBy(() -> jdbc.update("insert into coupons (code, type, value) values (?, 'FIXED', 50)", code.toLowerCase()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void orderItemQuantityAndEnumValuesAreChecked() {
        User u = newUser();
        var order = newOrder(u, com.maandhaga.entity.enums.OrderStatus.PLACED, java.time.Instant.now());
        assertRejectedBy(() -> jdbc.update("update orders set status = 'BOGUS' where id = ?", order.getId()), "ck_orders_status");
        ProductVariant v = newVariant(newProduct(), "M", "Gold");
        assertRejectedBy(() -> jdbc.update("insert into order_items (order_id, variant_id, product_id, product_name, sku, unit_price, mrp, quantity, line_total) "
                + "values (?, ?, ?, 'n', 's', 1, 1, 0, 0)", order.getId(), v.getId(), v.getProduct().getId()), "ck_order_items_quantity");
    }

    @Test
    void foreignKeysRejectOrphans() {
        assertThatThrownBy(() -> jdbc.update("insert into addresses (user_id, full_name, phone, line1, city, state, pincode) "
                + "values (999999999, 'a', '1', 'l', 'c', 's', '1')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
