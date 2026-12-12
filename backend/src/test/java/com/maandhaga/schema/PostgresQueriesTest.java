package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.NewsletterSubscriberRepository;
import com.maandhaga.repository.UserLockRepository;
import com.maandhaga.service.spec.ProductSpecifications;

/**
 * PostgreSQL-specific query behaviour: optional "(:param is null or ...)" filters (untyped null parameters are a
 * classic PostgreSQL failure), the row-lock query, and case-insensitive product search with its indexes.
 */
class PostgresQueriesTest extends AbstractSchemaTest {

    @Autowired CouponRepository couponRepository;
    @Autowired NewsletterSubscriberRepository newsletterRepository;
    @Autowired UserLockRepository userLockRepository;

    // ---- optional filters: every parameter null, and every parameter set --------------------------------------

    @Test
    void couponSearchWorksWithNullAndSetFilters() {
        Coupon c = new Coupon();
        c.setCode(unique("SRCH").toUpperCase());
        c.setDescription("Festive Offer");
        c.setType(CouponType.FIXED);
        c.setDiscountValue(new java.math.BigDecimal("50.00"));
        c.setActive(true);
        couponRepository.saveAndFlush(c);

        var all = couponRepository.search(null, null, PageRequest.of(0, 100));
        assertThat(all.getContent()).extracting(Coupon::getCode).contains(c.getCode());
        var byPattern = couponRepository.search("%festive offer%", null, PageRequest.of(0, 100));
        assertThat(byPattern.getContent()).extracting(Coupon::getCode).contains(c.getCode());
        var inactive = couponRepository.search("%festive offer%", false, PageRequest.of(0, 100));
        assertThat(inactive.getContent()).extracting(Coupon::getCode).doesNotContain(c.getCode());
        var active = couponRepository.search(null, true, PageRequest.of(0, 100));
        assertThat(active.getContent()).extracting(Coupon::getCode).contains(c.getCode());
        assertThat(couponRepository.search("%" + c.getCode().toLowerCase() + "%", true, PageRequest.of(0, 5)).getTotalElements())
                .isEqualTo(1);
    }

    @Test
    void couponUpdateQueriesAndPatternSearchesRunOnPostgres() {
        Coupon c = new Coupon();
        c.setCode(unique("UPD").toUpperCase());
        c.setDescription("Limited");
        c.setType(CouponType.PERCENT);
        c.setDiscountValue(new java.math.BigDecimal("10.00"));
        c.setUsageLimit(1);
        c.setActive(true);
        couponRepository.saveAndFlush(c);
        Long id = c.getId();

        assertThat(couponRepository.takeUse(id)).as("first use available").isEqualTo(1);
        assertThat(couponRepository.takeUse(id)).as("limit of 1 exhausted").isZero();
        assertThat(couponRepository.giveBackUse(id)).isEqualTo(1);
        assertThat(couponRepository.giveBackUse(id)).as("never below zero").isZero();
        assertThat(couponRepository.incrementUsedCountIfAvailable(id)).isEqualTo(1);
        assertThat(couponRepository.decrementUsedCount(id)).isEqualTo(1);
        assertThat(couponRepository.searchByActive("%" + c.getCode().toLowerCase() + "%", true, PageRequest.of(0, 5))
                .getTotalElements()).isEqualTo(1);
        assertThat(couponRepository.findByCodeIgnoreCase(c.getCode().toLowerCase())).isPresent();
        assertThat(couponRepository.existsByCodeIgnoreCaseAndIdNot(c.getCode().toLowerCase(), id)).isFalse();
    }

    @Test
    void newsletterSearchWorksWithNullAndSetFilters() {
        NewsletterSubscriber s = new NewsletterSubscriber();
        s.setEmail(unique("news") + "@example.test");
        s.setStatus(NewsletterStatus.SUBSCRIBED);
        s.setSubscribedAt(Instant.now());
        newsletterRepository.saveAndFlush(s);

        assertThat(newsletterRepository.search(null, null, PageRequest.of(0, 100)).getContent())
                .extracting(NewsletterSubscriber::getEmail).contains(s.getEmail());
        assertThat(newsletterRepository.search("%" + s.getEmail() + "%", NewsletterStatus.SUBSCRIBED, PageRequest.of(0, 10))
                .getTotalElements()).isEqualTo(1);
        assertThat(newsletterRepository.search("%" + s.getEmail() + "%", NewsletterStatus.UNSUBSCRIBED, PageRequest.of(0, 10))
                .getTotalElements()).isZero();
    }

    @Test
    void userSearchWorksWithNullAndSetFilters() {
        User u = newUserWithRole(RoleName.ADMIN);
        assertThat(userRepository.search(null, null, null, PageRequest.of(0, 200)).getContent()).extracting(User::getId)
                .contains(u.getId());
        assertThat(userRepository.search("%" + u.getEmail().toLowerCase() + "%", UserStatus.ACTIVE, RoleName.ADMIN,
                PageRequest.of(0, 10)).getContent()).extracting(User::getId).containsExactly(u.getId());
        assertThat(userRepository.search("%" + u.getEmail().toLowerCase() + "%", UserStatus.BLOCKED, null,
                PageRequest.of(0, 10)).getTotalElements()).isZero();
        assertThat(userRepository.search(null, null, RoleName.CUSTOMER, PageRequest.of(0, 10)).getContent())
                .extracting(User::getId).doesNotContain(u.getId());
    }

    @Test
    void orderAdminSearchWorksWithNullAndSetFilters() {
        User u = newUser();
        Instant now = Instant.now();
        var order = newOrder(u, OrderStatus.PLACED, now);

        assertThat(orderRepository.searchAdmin(null, null, null, null, PageRequest.of(0, 500)).getContent())
                .extracting(o -> o.getId()).contains(order.getId());
        assertThat(orderRepository.searchAdmin("%" + order.getOrderNumber().toLowerCase() + "%", OrderStatus.PLACED,
                now.minusSeconds(3600), now.plusSeconds(3600), PageRequest.of(0, 10)).getContent())
                .extracting(o -> o.getId()).containsExactly(order.getId());
        assertThat(orderRepository.searchAdmin(null, null, now.minusSeconds(3600), null, PageRequest.of(0, 500)).getContent())
                .extracting(o -> o.getId()).contains(order.getId());
        assertThat(orderRepository.searchAdmin(null, null, null, now.minusSeconds(3600), PageRequest.of(0, 500)).getContent())
                .extracting(o -> o.getId()).doesNotContain(order.getId());
        assertThat(orderRepository.searchAdmin(null, OrderStatus.CANCELLED, null, null, PageRequest.of(0, 500)).getContent())
                .extracting(o -> o.getId()).doesNotContain(order.getId());
    }

    // ---- locks --------------------------------------------------------------------------------------------

    @Test
    void userRowLockQueryRunsOnPostgres() {
        User u = newUser();
        assertThat(userLockRepository.lockById(u.getId())).map(User::getId).contains(u.getId());
        assertThat(userLockRepository.lockById(-1L)).isEmpty();
    }

    @Test
    void inventoryRowLocksAreTakenInAscendingVariantOrder() {
        Product p = newProduct();
        var v1 = newVariant(p, "S", "Black");
        var v2 = newVariant(p, "M", "Black");
        var v3 = newVariant(p, "L", "Black");
        newInventory(v3, 5, 0);
        newInventory(v1, 5, 0);
        newInventory(v2, 5, 0);
        var locked = inventoryRepository.lockByVariantIdsOrderByVariantIdAsc(Set.of(v3.getId(), v1.getId(), v2.getId()));
        assertThat(locked).extracting(i -> i.getVariant().getId()).containsExactly(v1.getId(), v2.getId(), v3.getId());
    }

    // ---- product search -----------------------------------------------------------------------------------

    private List<Long> search(String phrase, List<String> tokens) {
        return productRepository.findAll(ProductSpecifications.hasStatus(ProductStatus.ACTIVE)
                        .and(ProductSpecifications.textSearch(phrase, tokens, Set.of(), false)))
                .stream().map(Product::getId).collect(Collectors.toList());
    }

    @Test
    void textSearchIsCaseInsensitiveAccentTolerantAndNullDescriptionSafe() {
        String tag = "zq" + Long.toString(System.nanoTime(), 36).replaceAll("[^a-z]", "x");
        Product withAccent = newProduct();
        withAccent.setName("Café Kurta " + tag.toUpperCase());
        withAccent.setDescription("Hand-Woven RÉSUMÉ fabric");
        productRepository.saveAndFlush(withAccent);
        Product noDescription = newProduct();
        noDescription.setName("Plain " + tag + " Saree");
        noDescription.setDescription(null);
        productRepository.saveAndFlush(noDescription);

        assertThat(search(tag, List.of(tag))).containsExactlyInAnyOrder(withAccent.getId(), noDescription.getId());
        assertThat(search("CAFÉ " + tag, List.of("café", tag))).containsExactly(withAccent.getId());
        assertThat(search("résumé", List.of("résumé"))).as("description match, accents, any case")
                .contains(withAccent.getId()).doesNotContain(noDescription.getId());
        assertThat(search("no-such-" + tag, List.of("no-such-" + tag))).isEmpty();

        var ids = productRepository.searchFullTextIds("woven fabric", PageRequest.of(0, 50));
        assertThat(ids.getContent()).contains(withAccent.getId());
    }

    @Test
    void trigramIndexesServeTheCaseInsensitiveLikeSearch() {
        jdbc.execute("set local enable_seqscan = off");
        String planName = String.join("\n", jdbc.queryForList(
                "explain select id from products where lower(name) like '%kurta%'", String.class));
        assertThat(planName).contains("idx_products_name_trgm");
        String planDescription = String.join("\n", jdbc.queryForList(
                "explain select id from products where lower(description) like '%woven%'", String.class));
        assertThat(planDescription).contains("idx_products_description_trgm");
        String planVector = String.join("\n", jdbc.queryForList(
                "explain select id from products where search_vector @@ websearch_to_tsquery('simple', 'woven')", String.class));
        assertThat(planVector).contains("idx_products_search_vector");
    }
}
