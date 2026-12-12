package com.maandhaga.adminops;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;
import com.maandhaga.util.MoneyUtil;

/**
 * Fixtures for the admin-ops tests: a signed-in ADMIN (real JWT) and builders that write orders, products and stock
 * straight through the repositories. Tests are transactional (rolled back) and use random suffixes; assertions on
 * aggregates compare deltas because the database is shared with other test classes.
 */
@Transactional
abstract class AbstractAdminOpsTest extends AbstractIntegrationTest {

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected TestAuth testAuth;
    @Autowired protected UserRepository userRepository;
    @Autowired protected OrderRepository orderRepository;
    @Autowired protected OrderItemRepository orderItemRepository;
    @Autowired protected CategoryRepository categoryRepository;
    @Autowired protected ProductRepository productRepository;
    @Autowired protected ProductVariantRepository variantRepository;
    @Autowired protected ProductSizeRepository sizeRepository;
    @Autowired protected ProductColorRepository colorRepository;
    @Autowired protected InventoryRepository inventoryRepository;

    protected TestAuth.TestUser admin;

    @BeforeEach
    void setUpAdmin() {
        admin = testAuth.newAdmin();
    }

    protected static String random() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    protected MockHttpServletRequestBuilder asAdmin(MockHttpServletRequestBuilder b) {
        return b.header("Authorization", admin.bearer());
    }

    protected MockHttpServletRequestBuilder asToken(MockHttpServletRequestBuilder b, String token) {
        return b.header("Authorization", TestAuth.bearer(token));
    }

    protected MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, Object body) throws Exception {
        return asAdmin(b).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected JsonNode data(MvcResult result) throws Exception {
        return body(result).get("data");
    }

    protected static BigDecimal money(JsonNode n) {
        return new BigDecimal(n.asText()).setScale(2);
    }

    protected User user(TestAuth.TestUser u) {
        return userRepository.findById(u.id()).orElseThrow();
    }

    protected Order newOrder(User user, OrderStatus status, String total, Instant placedAt) {
        Order o = new Order();
        o.setOrderNumber("MD-A" + random().toUpperCase() + random().substring(0, 3).toUpperCase());
        o.setUser(user);
        o.setStatus(status);
        o.setPaymentMethod(PaymentMethod.COD);
        o.setPaymentStatus(PaymentStatus.COD_PENDING);
        o.setSubtotal(MoneyUtil.of(total));
        o.setTotalAmount(MoneyUtil.of(total));
        o.setShipFullName("Test Buyer");
        o.setShipPhone("9876543210");
        o.setShipLine1("1 Test Street");
        o.setShipCity("Chennai");
        o.setShipState("Tamil Nadu");
        o.setShipPincode("600001");
        o.setCustomerEmail(user.getEmail());
        o.setPlacedAt(placedAt);
        if (status == OrderStatus.DELIVERED) {
            o.setDeliveredAt(placedAt);
        }
        return orderRepository.saveAndFlush(o);
    }

    protected OrderItem newLine(Order order, ProductVariant variant, int qty, String lineTotal) {
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setVariant(variant);
        item.setProduct(variant.getProduct());
        item.setProductName(variant.getProduct().getName());
        item.setSku(variant.getSku());
        item.setUnitPrice(variant.getProduct().getSalePrice());
        item.setMrp(variant.getProduct().getMrp());
        item.setQuantity(qty);
        item.setLineTotal(MoneyUtil.of(lineTotal));
        return orderItemRepository.saveAndFlush(item);
    }

    protected Category newCategory() {
        Category c = new Category();
        c.setName("Ops Cat " + random());
        c.setSlug("ops-cat-" + random());
        c.setActive(true);
        c.setSortOrder(5);
        return categoryRepository.saveAndFlush(c);
    }

    protected Product newProduct(String name) {
        Product p = new Product();
        p.setName(name + " " + random());
        p.setSlug("ops-p-" + random());
        p.setSkuBase("OPS-" + random().toUpperCase());
        p.setCategory(newCategory());
        p.setMrp(MoneyUtil.of("1000"));
        p.setSalePrice(MoneyUtil.of("800"));
        p.setDiscountPct(MoneyUtil.discountPercent(new BigDecimal("1000"), new BigDecimal("800")));
        p.setStatus(ProductStatus.ACTIVE);
        return productRepository.saveAndFlush(p);
    }

    protected ProductVariant newVariant(Product p, String size, String color, int onHand, Integer threshold) {
        var s = sizeRepository.findByLabelIgnoreCase(size).orElseThrow();
        var c = colorRepository.findByNameIgnoreCase(color).orElseThrow();
        ProductVariant v = new ProductVariant();
        v.setProduct(p);
        v.setSize(s);
        v.setColor(c);
        v.setSku(p.getSkuBase() + "-" + s.getLabel() + "-" + c.getName().toUpperCase());
        v = variantRepository.saveAndFlush(v);
        Inventory inv = new Inventory();
        inv.setVariant(v);
        inv.setOnHand(onHand);
        inv.setLowStockThreshold(threshold);
        inventoryRepository.saveAndFlush(inv);
        return v;
    }
}
