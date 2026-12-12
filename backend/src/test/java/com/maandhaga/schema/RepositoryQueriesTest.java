package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Address;
import com.maandhaga.entity.Banner;
import com.maandhaga.entity.Cart;
import com.maandhaga.entity.CartItem;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.HomepageSection;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.PasswordResetToken;
import com.maandhaga.entity.PaymentEvent;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.RefreshToken;
import com.maandhaga.entity.User;
import com.maandhaga.entity.Wishlist;
import com.maandhaga.entity.WishlistItem;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.MenuGroup;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.BannerRepository;
import com.maandhaga.repository.CartItemRepository;
import com.maandhaga.repository.CartRepository;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.HomepageSectionRepository;
import com.maandhaga.repository.MenuItemRepository;
import com.maandhaga.repository.PasswordResetTokenRepository;
import com.maandhaga.repository.PaymentEventRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.SiteSettingRepository;
import com.maandhaga.repository.WishlistItemRepository;
import com.maandhaga.repository.WishlistRepository;

/** Exercises the repository queries other tasks rely on (and the entity mappings behind them). */
class RepositoryQueriesTest extends AbstractSchemaTest {

    @Autowired
    RefreshTokenRepository refreshTokenRepository;
    @Autowired
    PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired
    AddressRepository addressRepository;
    @Autowired
    CouponRepository couponRepository;
    @Autowired
    CartRepository cartRepository;
    @Autowired
    CartItemRepository cartItemRepository;
    @Autowired
    WishlistRepository wishlistRepository;
    @Autowired
    WishlistItemRepository wishlistItemRepository;
    @Autowired
    SiteSettingRepository siteSettingRepository;
    @Autowired
    MenuItemRepository menuItemRepository;
    @Autowired
    HomepageSectionRepository homepageSectionRepository;
    @Autowired
    BannerRepository bannerRepository;
    @Autowired
    PaymentEventRepository paymentEventRepository;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    // ---- identity ------------------------------------------------------------------------------------------

    @Test
    void userLookupsByEmailAndRoles() {
        User admin = newUserWithRole(RoleName.ADMIN);
        em.clear();

        assertThat(userRepository.findByEmailIgnoreCase(admin.getEmail().toUpperCase())).isPresent();
        User loaded = userRepository.findWithRolesByEmailIgnoreCase(admin.getEmail()).orElseThrow();
        assertThat(loaded.getRoles()).extracting(r -> r.getName()).containsExactly(RoleName.ADMIN);
        assertThat(userRepository.existsByEmailIgnoreCase(admin.getEmail())).isTrue();
        assertThat(userRepository.existsByEmailIgnoreCase("nobody-" + unique("x") + "@example.test")).isFalse();
        assertThat(userRepository.existsByRoles_Name(RoleName.ADMIN)).isTrue();
        assertThat(userRepository.findWithRolesById(admin.getId())).isPresent();
    }

    @Test
    void userSearchFiltersByTextStatusAndRole() {
        String token = unique("srch").toLowerCase();
        User u = newUserWithRole(RoleName.CUSTOMER);
        u.setName("Zed " + token);
        userRepository.saveAndFlush(u);
        em.clear();

        Page<User> hit = userRepository.search("%" + token + "%", null, null, PageRequest.of(0, 10));
        assertThat(hit.getContent()).extracting(User::getId).containsExactly(u.getId());
        assertThat(userRepository.search("%" + token + "%", com.maandhaga.entity.enums.UserStatus.BLOCKED, null, PageRequest.of(0, 10))
                .getTotalElements()).isZero();
        assertThat(userRepository.search("%" + token + "%", null, RoleName.ADMIN, PageRequest.of(0, 10)).getTotalElements()).isZero();
        assertThat(userRepository.search("%" + token + "%", null, RoleName.CUSTOMER, PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
    }

    @Test
    void refreshTokenLookupAndRevokeAllForUser() {
        User u = newUser();
        User other = newUser();
        RefreshToken a = token(u, "fam-a", false);
        RefreshToken b = token(u, "fam-a", false);
        RefreshToken alreadyRevoked = token(u, "fam-b", true);
        RefreshToken othersToken = token(other, "fam-c", false);
        em.flush();

        assertThat(refreshTokenRepository.findByTokenHash(a.getTokenHash())).isPresent();
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(u.getId())).isEqualTo(2);

        int revoked = refreshTokenRepository.revokeAllForUser(u.getId(), Instant.now());
        assertThat(revoked).isEqualTo(2);
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(u.getId())).isZero();
        assertThat(refreshTokenRepository.findById(b.getId()).orElseThrow().getRevokedAt()).isNotNull();
        assertThat(refreshTokenRepository.findById(alreadyRevoked.getId()).orElseThrow().getRevokedAt()).isNotNull();
        assertThat(refreshTokenRepository.findById(othersToken.getId()).orElseThrow().getRevokedAt()).isNull();
    }

    @Test
    void refreshTokenFamilyRevokeAndExpiryCleanup() {
        User u = newUser();
        token(u, "fam-x", false);
        token(u, "fam-x", false);
        RefreshToken keep = token(u, "fam-y", false);
        RefreshToken expired = token(u, "fam-z", false);
        expired.setExpiresAt(Instant.now().minus(40, ChronoUnit.DAYS));
        em.flush();

        assertThat(refreshTokenRepository.revokeFamily("fam-x", Instant.now())).isEqualTo(2);
        assertThat(refreshTokenRepository.findById(keep.getId()).orElseThrow().getRevokedAt()).isNull();
        assertThat(refreshTokenRepository.deleteExpiredBefore(Instant.now().minus(30, ChronoUnit.DAYS))).isGreaterThanOrEqualTo(1);
        assertThat(refreshTokenRepository.findById(expired.getId())).isEmpty();
    }

    @Test
    void passwordResetTokensCanBeInvalidatedPerUser() {
        User u = newUser();
        PasswordResetToken t1 = resetToken(u);
        PasswordResetToken t2 = resetToken(u);
        em.flush();

        assertThat(passwordResetTokenRepository.findByTokenHash(t1.getTokenHash())).isPresent();
        assertThat(passwordResetTokenRepository.invalidateAllForUser(u.getId(), Instant.now())).isEqualTo(2);
        assertThat(passwordResetTokenRepository.findById(t2.getId()).orElseThrow().getUsedAt()).isNotNull();
    }

    @Test
    void addressOwnershipAndDefaultHandling() {
        User u = newUser();
        User other = newUser();
        Address a1 = address(u, false);
        Address a2 = address(u, true);
        Address foreign = address(other, true);
        em.flush();

        assertThat(addressRepository.findByUserIdOrderByDefaultAddressDescIdDesc(u.getId())).extracting(Address::getId)
                .containsExactly(a2.getId(), a1.getId());
        assertThat(addressRepository.findByIdAndUserId(foreign.getId(), u.getId())).isEmpty();
        assertThat(addressRepository.findFirstByUserIdAndDefaultAddressTrue(u.getId())).get().extracting(Address::getId).isEqualTo(a2.getId());
        assertThat(addressRepository.clearDefaultForUser(u.getId())).isEqualTo(1);
        assertThat(addressRepository.findFirstByUserIdAndDefaultAddressTrue(u.getId())).isEmpty();
        assertThat(addressRepository.findFirstByUserIdAndDefaultAddressTrue(other.getId())).isPresent();
    }

    // ---- coupons, cart, wishlist ---------------------------------------------------------------------------

    @Test
    void couponByCodeIsCaseInsensitiveAndUsageIsAtomicallyLimited() {
        String code = unique("SAVE").toUpperCase();
        Coupon c = new Coupon();
        c.setCode(code);
        c.setType(CouponType.PERCENT);
        c.setDiscountValue(new BigDecimal("10.00"));
        c.setUsageLimit(2);
        couponRepository.saveAndFlush(c);

        assertThat(couponRepository.findByCodeIgnoreCase(code.toLowerCase())).isPresent();
        assertThat(couponRepository.existsByCodeIgnoreCase(code.toLowerCase())).isTrue();
        assertThat(couponRepository.findByCodeIgnoreCase("nope-" + code)).isEmpty();

        assertThat(couponRepository.incrementUsedCountIfAvailable(c.getId())).isEqualTo(1);
        assertThat(couponRepository.incrementUsedCountIfAvailable(c.getId())).isEqualTo(1);
        assertThat(couponRepository.incrementUsedCountIfAvailable(c.getId())).isZero();
        assertThat(couponRepository.findById(c.getId()).orElseThrow().getUsedCount()).isEqualTo(2);
        assertThat(couponRepository.decrementUsedCount(c.getId())).isEqualTo(1);
        assertThat(couponRepository.findById(c.getId()).orElseThrow().getUsedCount()).isEqualTo(1);
    }

    @Test
    void cartAndWishlistLookupByUser() {
        User u = newUser();
        ProductVariant variant = newVariant(newProduct(), "M", "Black");

        Cart cart = new Cart();
        cart.setUser(u);
        cartRepository.saveAndFlush(cart);
        CartItem item = new CartItem();
        item.setCart(cart);
        item.setVariant(variant);
        item.setQuantity(3);
        cartItemRepository.saveAndFlush(item);
        em.clear();

        Cart found = cartRepository.findByUserId(u.getId()).orElseThrow();
        List<CartItem> items = cartItemRepository.findByCartIdOrderByIdAsc(found.getId());
        assertThat(items).hasSize(1);
        assertThat(items.get(0).getVariant().getProduct().getName()).startsWith("Product");
        assertThat(items.get(0).getVariant().getSize().getLabel()).isEqualTo("M");
        assertThat(cartItemRepository.sumQuantityByCartId(found.getId())).isEqualTo(3);
        assertThat(cartItemRepository.findByIdAndCartUserId(items.get(0).getId(), u.getId())).isPresent();
        assertThat(cartItemRepository.findByIdAndCartUserId(items.get(0).getId(), newUser().getId())).isEmpty();
        assertThat(cartItemRepository.deleteByCartId(found.getId())).isEqualTo(1);

        Wishlist w = new Wishlist();
        w.setUser(u);
        wishlistRepository.saveAndFlush(w);
        Product p = newProduct();
        WishlistItem wi = new WishlistItem();
        wi.setWishlist(w);
        wi.setProduct(p);
        wishlistItemRepository.saveAndFlush(wi);
        em.clear();

        Wishlist fw = wishlistRepository.findByUserId(u.getId()).orElseThrow();
        assertThat(wishlistItemRepository.findByWishlistIdOrderByCreatedAtDescIdDesc(fw.getId())).hasSize(1);
        assertThat(wishlistItemRepository.findProductIdsByWishlistId(fw.getId())).containsExactly(p.getId());
        assertThat(wishlistItemRepository.existsByWishlistIdAndProductId(fw.getId(), p.getId())).isTrue();
        assertThat(wishlistItemRepository.deleteByWishlistIdAndProductId(fw.getId(), p.getId())).isEqualTo(1);
    }

    // ---- catalog / inventory -------------------------------------------------------------------------------

    @Test
    void productSpecificationsAndListQueries() {
        Product active = newProduct("700.00", "900.00", ProductStatus.ACTIVE);
        active.setNewArrival(true);
        active.setSoldCount(50);
        productRepository.saveAndFlush(active);
        Product draft = newProduct("100.00", "200.00", ProductStatus.DRAFT);

        Specification<Product> cheapActive = (root, q, cb) -> cb.and(
                cb.equal(root.get("status"), ProductStatus.ACTIVE),
                cb.lessThanOrEqualTo(root.get("salePrice"), new BigDecimal("700.00")),
                cb.equal(root.get("id"), active.getId()));
        assertThat(productRepository.findAll(cheapActive)).extracting(Product::getId).containsExactly(active.getId());
        assertThat(productRepository.findAll((root, q, cb) -> cb.equal(root.get("id"), draft.getId()))).hasSize(1);

        assertThat(productRepository.findBySlug(active.getSlug())).isPresent();
        assertThat(productRepository.findWithCategoryBySlugAndStatus(active.getSlug(), ProductStatus.ACTIVE)).get()
                .satisfies(p -> assertThat(p.getCategory().getSlug()).isEqualTo("kurtis"));
        assertThat(productRepository.findWithCategoryBySlugAndStatus(draft.getSlug(), ProductStatus.ACTIVE)).isEmpty();

        Page<Product> arrivals = productRepository.findByStatusAndNewArrivalTrue(ProductStatus.ACTIVE, PageRequest.of(0, 100));
        assertThat(arrivals.getContent()).extracting(Product::getId).contains(active.getId());
        Page<Product> best = productRepository.findByStatusAndSoldCountGreaterThan(ProductStatus.ACTIVE, 0,
                PageRequest.of(0, 100, Sort.by(Sort.Direction.DESC, "soldCount")));
        assertThat(best.getContent()).extracting(Product::getId).contains(active.getId());
        assertThat(productRepository.suggestByName(ProductStatus.ACTIVE, "%" + active.getName().toLowerCase() + "%", PageRequest.of(0, 5)))
                .extracting(Product::getId).containsExactly(active.getId());
        assertThat(productRepository.minSalePrice(ProductStatus.ACTIVE)).isNotNull();

        assertThat(productRepository.incrementSoldCount(active.getId(), 5)).isEqualTo(1);
        assertThat(productRepository.findById(active.getId()).orElseThrow().getSoldCount()).isEqualTo(55);
        assertThat(productRepository.updateRatingStats(active.getId(), new BigDecimal("4.50"), 2)).isEqualTo(1);
        assertThat(productRepository.findById(active.getId()).orElseThrow().getAvgRating()).isEqualByComparingTo("4.50");
    }

    @Test
    void productEntityHasOptimisticVersion() {
        Product p = newProduct();
        assertThat(p.getVersion()).isEqualTo(0L);
        p.setName("Renamed " + p.getSlug());
        productRepository.saveAndFlush(p);
        assertThat(p.getVersion()).isEqualTo(1L);
    }

    @Test
    void inventoryLockLookupReturnsRowsInAscendingVariantOrder() {
        Product product = newProduct();
        ProductVariant v1 = newVariant(product, "S", "Black");
        ProductVariant v2 = newVariant(product, "M", "Black");
        ProductVariant v3 = newVariant(product, "L", "Black");
        newInventory(v3, 3, 0);
        newInventory(v1, 1, 0);
        newInventory(v2, 2, 0);
        em.clear();

        List<Inventory> locked = inventoryRepository.lockByVariantIdsOrderByVariantIdAsc(List.of(v3.getId(), v1.getId(), v2.getId()));
        assertThat(locked).extracting(i -> i.getVariant().getId()).containsExactly(v1.getId(), v2.getId(), v3.getId());
        assertThat(inventoryRepository.lockByVariantId(v2.getId())).get().extracting(Inventory::getOnHand).isEqualTo(2);
        assertThat(inventoryRepository.findByVariantId(v1.getId())).isPresent();
        assertThat(inventoryRepository.sumAvailableByProductId(product.getId())).isEqualTo(6);
    }

    @Test
    void lowStockQueryUsesPerRowThresholdThenTheDefault() {
        Product product = newProduct();
        ProductVariant low = newVariant(product, "S", "Maroon");
        ProductVariant healthy = newVariant(product, "M", "Maroon");
        ProductVariant customThreshold = newVariant(product, "L", "Maroon");
        newInventory(low, 4, 0);
        newInventory(healthy, 50, 0);
        Inventory custom = newInventory(customThreshold, 12, 0);
        custom.setLowStockThreshold(20);
        inventoryRepository.saveAndFlush(custom);
        em.clear();

        Page<Inventory> page = inventoryRepository.findLowStock(5, PageRequest.of(0, 1000));
        List<Long> variantIds = page.getContent().stream().map(i -> i.getVariant().getId()).toList();
        assertThat(variantIds).contains(low.getId(), customThreshold.getId()).doesNotContain(healthy.getId());
    }

    // ---- orders --------------------------------------------------------------------------------------------

    @Test
    void ordersByNumberUserStatusAndPaging() {
        User u = newUser();
        User other = newUser();
        Instant now = Instant.now();
        Order o1 = newOrder(u, OrderStatus.PLACED, now.minus(3, ChronoUnit.DAYS));
        Order o2 = newOrder(u, OrderStatus.DELIVERED, now.minus(2, ChronoUnit.DAYS));
        Order o3 = newOrder(u, OrderStatus.PLACED, now.minus(1, ChronoUnit.DAYS));
        Order foreign = newOrder(other, OrderStatus.PLACED, now);

        assertThat(orderRepository.findByOrderNumber(o1.getOrderNumber())).isPresent();
        assertThat(orderRepository.findByOrderNumberAndUserId(o1.getOrderNumber(), u.getId())).isPresent();
        assertThat(orderRepository.findByOrderNumberAndUserId(foreign.getOrderNumber(), u.getId())).isEmpty();
        assertThat(orderRepository.existsByOrderNumber(o2.getOrderNumber())).isTrue();

        Page<Order> first = orderRepository.findByUserId(u.getId(), PageRequest.of(0, 2, Sort.by(Sort.Direction.DESC, "placedAt")));
        assertThat(first.getTotalElements()).isEqualTo(3);
        assertThat(first.getTotalPages()).isEqualTo(2);
        assertThat(first.getContent()).extracting(Order::getId).containsExactly(o3.getId(), o2.getId());
        Page<Order> second = orderRepository.findByUserId(u.getId(), PageRequest.of(1, 2, Sort.by(Sort.Direction.DESC, "placedAt")));
        assertThat(second.getContent()).extracting(Order::getId).containsExactly(o1.getId());

        Page<Order> placed = orderRepository.findByUserIdAndStatus(u.getId(), OrderStatus.PLACED, PageRequest.of(0, 10));
        assertThat(placed.getContent()).extracting(Order::getId).containsExactlyInAnyOrder(o1.getId(), o3.getId());
        assertThat(orderRepository.findByStatusAndPlacedAtBefore(OrderStatus.PLACED, now.minus(36, ChronoUnit.HOURS)))
                .extracting(Order::getId).contains(o1.getId()).doesNotContain(o3.getId());
        assertThat(orderRepository.findWithUserById(o1.getId())).isPresent();
    }

    @Test
    void adminOrderSearchSupportsOptionalFilters() {
        User u = newUser();
        Instant now = Instant.now();
        Order old = newOrder(u, OrderStatus.CONFIRMED, now.minus(10, ChronoUnit.DAYS));
        Order recent = newOrder(u, OrderStatus.PLACED, now.minus(1, ChronoUnit.DAYS));
        PageRequest page = PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "placedAt"));
        String emailPattern = "%" + u.getEmail().toLowerCase() + "%";

        // no filter except the pattern (all other parameters null)
        assertThat(orderRepository.searchAdmin(emailPattern, null, null, null, page).getContent())
                .extracting(Order::getId).containsExactly(recent.getId(), old.getId());
        // status filter
        assertThat(orderRepository.searchAdmin(emailPattern, OrderStatus.CONFIRMED, null, null, page).getContent())
                .extracting(Order::getId).containsExactly(old.getId());
        // date range [from, to)
        assertThat(orderRepository.searchAdmin(emailPattern, null, now.minus(3, ChronoUnit.DAYS), now, page).getContent())
                .extracting(Order::getId).containsExactly(recent.getId());
        // by order number
        assertThat(orderRepository.searchAdmin("%" + old.getOrderNumber().toLowerCase() + "%", null, null, null, page).getContent())
                .extracting(Order::getId).containsExactly(old.getId());
        // fully unfiltered still works
        assertThat(orderRepository.searchAdmin(null, null, null, null, PageRequest.of(0, 1)).getTotalElements()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void hasUserPurchasedAndReceivedProduct() {
        User buyer = newUser();
        User stranger = newUser();
        Product product = newProduct();
        ProductVariant variant = newVariant(product, "M", "Black");
        Order delivered = newOrder(buyer, OrderStatus.DELIVERED, Instant.now().minus(5, ChronoUnit.DAYS));
        delivered.setDeliveredAt(Instant.now().minus(3, ChronoUnit.DAYS));
        orderRepository.saveAndFlush(delivered);
        newOrderItem(delivered, variant, 1);

        Product notYetReceived = newProduct();
        ProductVariant variant2 = newVariant(notYetReceived, "M", "Black");
        Order shipped = newOrder(buyer, OrderStatus.SHIPPED, Instant.now().minus(1, ChronoUnit.DAYS));
        newOrderItem(shipped, variant2, 1);

        assertThat(orderItemRepository.hasUserReceivedProduct(buyer.getId(), product.getId())).isTrue();
        assertThat(orderItemRepository.hasUserReceivedProduct(buyer.getId(), notYetReceived.getId())).isFalse();
        assertThat(orderItemRepository.hasUserReceivedProduct(stranger.getId(), product.getId())).isFalse();
        assertThat(orderItemRepository.findReceivedByUserAndProduct(buyer.getId(), product.getId(), PageRequest.of(0, 1)))
                .hasSize(1);
        assertThat(orderItemRepository.findByOrderIdOrderByIdAsc(delivered.getId())).hasSize(1);
    }

    // ---- cms / settings ------------------------------------------------------------------------------------

    @Test
    void cmsListsAreOrderedBySortOrder() {
        List<String> sectionKeys = homepageSectionRepository.findByVisibleTrueOrderBySortOrderAscIdAsc().stream()
                .map(HomepageSection::getSectionKey).toList();
        assertThat(sectionKeys).containsSubsequence("categories", "new_arrivals", "best_sellers", "collections", "festive",
                "testimonials", "newsletter");

        List<MenuItem> header = menuItemRepository.findByMenuAndActiveTrueOrderBySortOrderAscIdAsc(MenuGroup.HEADER);
        assertThat(header).isNotEmpty();
        assertThat(header).extracting(MenuItem::getSortOrder).isSorted();
        assertThat(menuItemRepository.findByActiveTrueOrderByMenuAscSortOrderAscIdAsc()).extracting(MenuItem::getMenu)
                .contains(MenuGroup.FOOTER_HELP, MenuGroup.FOOTER_COMPANY);

        assertThat(siteSettingRepository.findBySettingKey("shipping.freeThreshold")).get()
                .satisfies(s -> assertThat(s.getSettingGroup()).isEqualTo("shipping"));
        assertThat(siteSettingRepository.findBySettingGroupOrderBySettingKeyAsc("cod")).extracting(s -> s.getSettingKey())
                .containsExactly("cod.enabled", "cod.fee", "cod.maxOrderAmount");
    }

    @Test
    void liveBannersRespectActiveFlagAndTimeWindow() {
        Instant now = Instant.now();
        Banner live = banner("live", true, now.minus(1, ChronoUnit.DAYS), now.plus(1, ChronoUnit.DAYS), 1);
        Banner open = banner("open-ended", true, null, null, 2);
        banner("inactive", false, null, null, 3);
        banner("expired", true, now.minus(5, ChronoUnit.DAYS), now.minus(1, ChronoUnit.DAYS), 4);
        banner("future", true, now.plus(1, ChronoUnit.DAYS), null, 5);

        List<Banner> found = bannerRepository.findLive(BannerPlacement.HERO, now);
        List<String> titles = found.stream().map(Banner::getTitle).toList();
        assertThat(titles).contains("live", "open-ended").doesNotContain("inactive", "expired", "future");
        assertThat(found.indexOf(live)).isLessThan(found.indexOf(open));
    }

    @Test
    void jsonColumnsRoundTripAsPlainJsonText() {
        HomepageSection s = new HomepageSection();
        s.setSectionKey(unique("sec"));
        s.setSortOrder(999);
        s.setConfig("{\"limit\":12,\"layout\":\"grid\"}");
        homepageSectionRepository.saveAndFlush(s);
        em.clear();

        String limit = jdbc.queryForObject("select config ->> 'limit' from homepage_sections where id = ?",
                String.class, s.getId());
        assertThat(limit).isEqualTo("12");
        HomepageSection loaded = homepageSectionRepository.findById(s.getId()).orElseThrow();
        assertThat(loaded.getConfig().replace(" ", "")).isEqualTo("{\"limit\":12,\"layout\":\"grid\"}");

        PaymentEvent ev = new PaymentEvent();
        ev.setProvider(PaymentProvider.RAZORPAY);
        ev.setProviderEventId(unique("evt"));
        ev.setEventType("payment.captured");
        ev.setPayload("{\"id\":\"pay_1\"}");
        paymentEventRepository.saveAndFlush(ev);
        assertThat(paymentEventRepository.existsByProviderEventId(ev.getProviderEventId())).isTrue();
        assertThat(jdbc.queryForObject("select payload ->> 'id' from payment_events where id = ?",
                String.class, ev.getId())).isEqualTo("pay_1");
    }

    // ---- auditing ------------------------------------------------------------------------------------------

    @Test
    void auditingFillsCreatedByFromNumericPrincipalName() {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("424242", "n/a", "ROLE_ADMIN"));
        Product p = newProduct();
        assertThat(p.getCreatedBy()).isEqualTo(424242L);
        assertThat(p.getUpdatedBy()).isEqualTo(424242L);
        assertThat(p.getCreatedAt()).isNotNull();
        assertThat(p.getUpdatedAt()).isNotNull();
        assertThat(jdbc.queryForObject("select created_by from products where id = ?", Long.class, p.getId())).isEqualTo(424242L);
    }

    @Test
    void auditingIgnoresAnonymousAndNonNumericPrincipals() {
        Product anonymous = newProduct();
        assertThat(anonymous.getCreatedBy()).isNull();

        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("not-a-number", "n/a", "ROLE_USER"));
        Product nonNumeric = newProduct();
        assertThat(nonNumeric.getCreatedBy()).isNull();
        assertThat(nonNumeric.getUpdatedBy()).isNull();
    }

    // ---- full text (needs committed rows, so no surrounding transaction) ----------------------------------

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void fullTextSearchFindsActiveProductsByNameAndDescription() {
        String word = "zxqweave" + Long.toString(System.nanoTime(), 36).replaceAll("[^a-z]", "q");
        Long categoryId = jdbc.queryForObject("select id from categories where slug = 'kurtis'", Long.class);
        String slug = unique("ft");
        jdbc.update("insert into products (name, slug, sku_base, description, category_id, mrp, sale_price, status) "
                + "values (?, ?, ?, ?, ?, 500, 400, 'ACTIVE')", "Lovely " + word + " kurti", slug, slug.toUpperCase(),
                "hand made " + word, categoryId);
        String draftSlug = unique("ftd");
        jdbc.update("insert into products (name, slug, sku_base, description, category_id, mrp, sale_price, status) "
                + "values (?, ?, ?, ?, ?, 500, 400, 'DRAFT')", "Hidden " + word, draftSlug, draftSlug.toUpperCase(), "x", categoryId);
        try {
            Page<Long> ids = productRepository.searchFullTextIds(word, PageRequest.of(0, 10));
            Long expected = jdbc.queryForObject("select id from products where slug = ?", Long.class, slug);
            assertThat(ids.getContent()).containsExactly(expected);
            assertThat(productRepository.findByIdIn(Set.copyOf(ids.getContent()))).hasSize(1);
        } finally {
            jdbc.update("delete from products where slug in (?, ?)", slug, draftSlug);
        }
    }

    // ---- helpers -------------------------------------------------------------------------------------------

    private RefreshToken token(User user, String family, boolean revoked) {
        RefreshToken t = new RefreshToken();
        t.setUser(user);
        t.setTokenHash(unique("hash") + "-" + System.nanoTime());
        t.setFamilyId(family);
        t.setExpiresAt(Instant.now().plus(7, ChronoUnit.DAYS));
        if (revoked) {
            t.setRevokedAt(Instant.now());
        }
        return refreshTokenRepository.save(t);
    }

    private PasswordResetToken resetToken(User user) {
        PasswordResetToken t = new PasswordResetToken();
        t.setUser(user);
        t.setTokenHash(unique("reset") + "-" + System.nanoTime());
        t.setExpiresAt(Instant.now().plus(30, ChronoUnit.MINUTES));
        return passwordResetTokenRepository.save(t);
    }

    private Address address(User user, boolean isDefault) {
        Address a = new Address();
        a.setUser(user);
        a.setFullName("Home");
        a.setPhone("9999999999");
        a.setLine1("1 Street");
        a.setCity("Pune");
        a.setState("Maharashtra");
        a.setPincode("411001");
        a.setDefaultAddress(isDefault);
        return addressRepository.save(a);
    }

    private Banner banner(String title, boolean active, Instant starts, Instant ends, int sort) {
        Banner b = new Banner();
        b.setPlacement(BannerPlacement.HERO);
        b.setTitle(title);
        b.setImageUrl("/placeholders/hero.svg");
        b.setActive(active);
        b.setStartsAt(starts);
        b.setEndsAt(ends);
        b.setSortOrder(sort);
        return bannerRepository.saveAndFlush(b);
    }
}
