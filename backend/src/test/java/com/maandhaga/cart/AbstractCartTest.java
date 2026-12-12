package com.maandhaga.cart;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.function.Consumer;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.CartItemRepository;
import com.maandhaga.repository.CartRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.CouponUsageRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;
import com.maandhaga.util.MoneyUtil;

/** Shared fixtures and HTTP helpers for the cart-task integration tests. Every created row uses a random suffix. */
abstract class AbstractCartTest extends AbstractIntegrationTest {

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected TestAuth testAuth;
    @Autowired protected CategoryRepository categoryRepository;
    @Autowired protected ProductRepository productRepository;
    @Autowired protected ProductVariantRepository variantRepository;
    @Autowired protected ProductSizeRepository sizeRepository;
    @Autowired protected ProductColorRepository colorRepository;
    @Autowired protected InventoryRepository inventoryRepository;
    @Autowired protected ProductImageRepository imageRepository;
    @Autowired protected OrderRepository orderRepository;
    @Autowired protected UserRepository userRepository;
    @Autowired protected CouponRepository couponRepository;
    @Autowired protected CouponUsageRepository couponUsageRepository;
    @Autowired protected CartRepository cartRepository;
    @Autowired protected CartItemRepository cartItemRepository;

    protected static String random() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    // ---- catalog fixtures -------------------------------------------------------------------------------

    protected Category newCategory() {
        Category c = new Category();
        c.setName("Cart cat " + random());
        c.setSlug("cart-cat-" + random());
        c.setActive(true);
        c.setSortOrder(5);
        return categoryRepository.save(c);
    }

    protected Product newProduct(String salePrice, Consumer<Product> tweak) {
        Product p = new Product();
        p.setName("Cart Product " + random());
        p.setSlug("cart-p-" + random());
        p.setSkuBase("CRT-" + random().toUpperCase());
        p.setCategory(newCategory());
        p.setMrp(MoneyUtil.of(new BigDecimal(salePrice).add(new BigDecimal("500"))));
        p.setSalePrice(MoneyUtil.of(salePrice));
        p.setStatus(ProductStatus.ACTIVE);
        if (tweak != null) {
            tweak.accept(p);
        }
        return productRepository.save(p);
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

    protected ProductImage newImage(Product p, String url, boolean primary) {
        ProductImage i = new ProductImage();
        i.setProduct(p);
        i.setUrl(url);
        i.setSortOrder(0);
        i.setPrimary(primary);
        return imageRepository.save(i);
    }

    protected Coupon newCoupon(CouponType type, String value, Consumer<Coupon> tweak) {
        Coupon c = new Coupon();
        c.setCode("T" + random().toUpperCase());
        c.setType(type);
        c.setDiscountValue(MoneyUtil.of(value));
        c.setMinOrderAmount(MoneyUtil.ZERO);
        c.setActive(true);
        if (tweak != null) {
            tweak.accept(c);
        }
        return couponRepository.saveAndFlush(c);
    }

    /** A committed-or-transactional order row of the user (coupon_usage needs a real order id). */
    protected Order newOrder(Long userId) {
        Order o = new Order();
        o.setOrderNumber("MD-C" + random().toUpperCase());
        o.setUser(userRepository.getReferenceById(userId));
        o.setStatus(OrderStatus.PLACED);
        o.setPaymentMethod(PaymentMethod.COD);
        o.setPaymentStatus(PaymentStatus.COD_PENDING);
        o.setSubtotal(MoneyUtil.of(1000));
        o.setTotalAmount(MoneyUtil.of(1000));
        o.setShipFullName("Test Buyer");
        o.setShipPhone("9876543210");
        o.setShipLine1("1 Test Street");
        o.setShipCity("Chennai");
        o.setShipState("Tamil Nadu");
        o.setShipPincode("600001");
        o.setCustomerEmail("buyer-" + random() + "@maandhaga.test");
        o.setPlacedAt(Instant.now());
        return orderRepository.saveAndFlush(o);
    }

    // ---- HTTP helpers -----------------------------------------------------------------------------------

    protected ResultActions getAs(String token, String url) throws Exception {
        return mvc.perform(get(url).header("Authorization", TestAuth.bearer(token)));
    }

    protected ResultActions postAs(String token, String url, Object body) throws Exception {
        return mvc.perform(post(url).header("Authorization", TestAuth.bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions putAs(String token, String url, Object body) throws Exception {
        return mvc.perform(put(url).header("Authorization", TestAuth.bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions patchAs(String token, String url, Object body) throws Exception {
        return mvc.perform(patch(url).header("Authorization", TestAuth.bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions deleteAs(String token, String url) throws Exception {
        return mvc.perform(delete(url).header("Authorization", TestAuth.bearer(token)));
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected JsonNode data(ResultActions actions) throws Exception {
        return body(actions.andReturn()).get("data");
    }

    protected static java.util.Map<String, Object> item(Long variantId, int quantity) {
        return java.util.Map.of("variantId", variantId, "quantity", quantity);
    }
}
