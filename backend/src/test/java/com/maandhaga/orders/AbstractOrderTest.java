package com.maandhaga.orders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.Address;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;
import com.maandhaga.support.TestAuth.TestUser;
import com.maandhaga.util.MoneyUtil;

/**
 * Shared fixtures and HTTP helpers of the orders-task integration tests. These tests commit real rows (checkout runs
 * in its own transactions), so every created id is remembered and removed in {@link #cleanUp()}. Test users are
 * never deleted (TestAuth creates unique e-mails); their orders, carts and addresses are.
 */
public abstract class AbstractOrderTest extends AbstractIntegrationTest {

    /** Default pricing with a Rs. 1000 product: subtotal 1000, shipping 99 (below 1999), COD fee 49. */
    protected static final BigDecimal TOTAL_FOR_1000_COD = new BigDecimal("1148.00");

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected TestAuth testAuth;
    @Autowired protected CategoryRepository categoryRepository;
    @Autowired protected ProductRepository productRepository;
    @Autowired protected ProductVariantRepository variantRepository;
    @Autowired protected ProductSizeRepository sizeRepository;
    @Autowired protected ProductColorRepository colorRepository;
    @Autowired protected InventoryRepository inventoryRepository;
    @Autowired protected AddressRepository addressRepository;
    @Autowired protected CouponRepository couponRepository;
    @Autowired protected OrderRepository orderRepository;
    @Autowired protected UserRepository userRepository;
    @Autowired protected SiteSettingsService settings;
    @Autowired protected NamedParameterJdbcTemplate jdbc;

    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> productIds = new ArrayList<>();
    private final List<Long> categoryIds = new ArrayList<>();
    private final List<Long> couponIds = new ArrayList<>();

    protected static String random() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    @AfterEach
    protected void cleanUp() {
        if (!userIds.isEmpty()) {
            MapSqlParameterSource u = new MapSqlParameterSource("u", userIds);
            String orders = "SELECT id FROM orders WHERE user_id IN (:u)";
            jdbc.update("DELETE FROM refunds WHERE order_id IN (" + orders + ")", u);
            jdbc.update("DELETE FROM payments WHERE order_id IN (" + orders + ")", u);
            jdbc.update("DELETE FROM coupon_usage WHERE order_id IN (" + orders + ")", u);
            jdbc.update("DELETE FROM orders WHERE user_id IN (:u)", u);
            jdbc.update("DELETE FROM carts WHERE user_id IN (:u)", u);
            jdbc.update("DELETE FROM addresses WHERE user_id IN (:u)", u);
        }
        if (!couponIds.isEmpty()) {
            jdbc.update("DELETE FROM carts WHERE coupon_id IN (:c)", new MapSqlParameterSource("c", couponIds));
            jdbc.update("DELETE FROM coupon_usage WHERE coupon_id IN (:c)", new MapSqlParameterSource("c", couponIds));
            jdbc.update("DELETE FROM coupons WHERE id IN (:c)", new MapSqlParameterSource("c", couponIds));
        }
        if (!productIds.isEmpty()) {
            MapSqlParameterSource p = new MapSqlParameterSource("p", productIds);
            jdbc.update("DELETE FROM inventory_movements WHERE variant_id IN "
                    + "(SELECT id FROM product_variants WHERE product_id IN (:p))", p);
            jdbc.update("DELETE FROM cart_items WHERE variant_id IN "
                    + "(SELECT id FROM product_variants WHERE product_id IN (:p))", p);
            jdbc.update("DELETE FROM products WHERE id IN (:p)", p);
        }
        if (!categoryIds.isEmpty()) {
            jdbc.update("DELETE FROM categories WHERE id IN (:c)", new MapSqlParameterSource("c", categoryIds));
        }
        userIds.clear();
        productIds.clear();
        categoryIds.clear();
        couponIds.clear();
    }

    // ---- fixtures ---------------------------------------------------------------------------------------------

    protected TestUser newCustomer() {
        TestUser u = testAuth.newCustomer();
        userIds.add(u.id());
        return u;
    }

    protected Product newProduct(String salePrice, Consumer<Product> tweak) {
        Category c = new Category();
        c.setName("Order cat " + random());
        c.setSlug("order-cat-" + random());
        c.setActive(true);
        c.setSortOrder(5);
        c = categoryRepository.save(c);
        categoryIds.add(c.getId());

        Product p = new Product();
        p.setName("Order Product " + random());
        p.setSlug("order-p-" + random());
        p.setSkuBase("ORD-" + random().toUpperCase());
        p.setCategory(c);
        p.setMrp(MoneyUtil.of(new BigDecimal(salePrice).add(new BigDecimal("500"))));
        p.setSalePrice(MoneyUtil.of(salePrice));
        p.setStatus(ProductStatus.ACTIVE);
        if (tweak != null) {
            tweak.accept(p);
        }
        p = productRepository.save(p);
        productIds.add(p.getId());
        return p;
    }

    protected ProductVariant newVariant(Product p, String size, String color, int stock) {
        ProductSize s = sizeRepository.findByLabelIgnoreCase(size).orElseThrow();
        ProductColor c = colorRepository.findByNameIgnoreCase(color).orElseThrow();
        ProductVariant v = new ProductVariant();
        v.setProduct(p);
        v.setSize(s);
        v.setColor(c);
        v.setSku(p.getSkuBase() + "-" + s.getLabel() + "-" + c.getName().toUpperCase());
        v = variantRepository.save(v);
        Inventory inv = new Inventory();
        inv.setVariant(v);
        inv.setOnHand(stock);
        inventoryRepository.save(inv);
        return v;
    }

    /** A Rs. 1000 product with one variant (size M, colour Red) and the given stock. */
    protected ProductVariant newVariant(int stock) {
        return newVariant(newProduct("1000", null), "M", "Red", stock);
    }

    protected Address newAddress(Long userId) {
        Address a = new Address();
        a.setUser(userRepository.getReferenceById(userId));
        a.setFullName("Asha Rao");
        a.setPhone("9876543210");
        a.setLine1("12 MG Road");
        a.setLine2("Flat 4");
        a.setLandmark("Near the park");
        a.setCity("Chennai");
        a.setState("Tamil Nadu");
        a.setPincode("600001");
        a.setDefaultAddress(true);
        return addressRepository.saveAndFlush(a);
    }

    protected Coupon newCoupon(CouponType type, String value, Consumer<Coupon> tweak) {
        Coupon c = new Coupon();
        c.setCode("O" + random().toUpperCase());
        c.setType(type);
        c.setDiscountValue(MoneyUtil.of(value));
        c.setMinOrderAmount(MoneyUtil.ZERO);
        c.setActive(true);
        if (tweak != null) {
            tweak.accept(c);
        }
        c = couponRepository.saveAndFlush(c);
        couponIds.add(c.getId());
        return c;
    }

    protected int onHand(Long variantId) {
        return inventoryRepository.findByVariantId(variantId).orElseThrow().getOnHand();
    }

    protected int reserved(Long variantId) {
        return inventoryRepository.findByVariantId(variantId).orElseThrow().getReserved();
    }

    /** Runs the action with the setting changed and restores the previous value afterwards. */
    protected void withSetting(String key, String value, ThrowingRunnable action) throws Exception {
        String previous = settings.getString(key);
        settings.updateAll(Map.of(key, value));
        try {
            action.run();
        } finally {
            settings.updateAll(Map.of(key, previous));
        }
    }

    @FunctionalInterface
    protected interface ThrowingRunnable {
        void run() throws Exception;
    }

    // ---- HTTP helpers -----------------------------------------------------------------------------------------

    protected ResultActions send(MockHttpServletRequestBuilder request, String token, Object body) throws Exception {
        if (token != null) {
            request.header("Authorization", TestAuth.bearer(token));
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        }
        return mvc.perform(request);
    }

    protected ResultActions getAs(String token, String url) throws Exception {
        return send(get(url), token, null);
    }

    protected ResultActions postAs(String token, String url, Object body) throws Exception {
        return send(post(url), token, body);
    }

    protected ResultActions patchAs(String token, String url, Object body) throws Exception {
        return send(patch(url), token, body);
    }

    protected ResultActions deleteAs(String token, String url) throws Exception {
        return send(delete(url), token, null);
    }

    protected JsonNode data(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString()).get("data");
    }

    protected JsonNode error(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString()).get("error");
    }

    protected void addToCart(String token, Long variantId, int quantity) throws Exception {
        postAs(token, "/api/v1/cart/items", Map.of("variantId", variantId, "quantity", quantity))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    }

    protected ResultActions checkout(String token, Long addressId) throws Exception {
        return postAs(token, "/api/v1/checkout", Map.of("addressId", addressId, "paymentMethod", "COD"));
    }

    protected ResultActions checkoutWithKey(String token, Long addressId, String key) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/v1/checkout").header("Idempotency-Key", key);
        return send(request, token, Map.of("addressId", addressId, "paymentMethod", "COD"));
    }

    /** User with an address and the variant in the cart; returns {user, address id}. */
    protected record Shopper(TestUser user, Long addressId) {
        String token() {
            return user.token();
        }
    }

    protected Shopper shopperWithCart(ProductVariant variant, int quantity) throws Exception {
        TestUser user = newCustomer();
        Address address = newAddress(user.id());
        addToCart(user.token(), variant.getId(), quantity);
        return new Shopper(user, address.getId());
    }

    /** Places a COD order for a fresh shopper and returns its JSON ({@code data} of the 201 response). */
    protected JsonNode placeOrder(Shopper shopper) throws Exception {
        ResultActions r = checkout(shopper.token(), shopper.addressId());
        r.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated());
        return data(r);
    }
}
