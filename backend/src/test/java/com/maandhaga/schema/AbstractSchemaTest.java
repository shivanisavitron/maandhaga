package com.maandhaga.schema;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.support.AbstractIntegrationTest;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Base for schema/repository tests: every test runs in a transaction that is rolled back, so the shared test
 * database is left untouched. Helpers create minimal valid rows with unique values.
 */
@Transactional
public abstract class AbstractSchemaTest extends AbstractIntegrationTest {

    @Autowired
    protected JdbcTemplate jdbc;
    @PersistenceContext
    protected EntityManager em;
    @Autowired
    protected UserRepository userRepository;
    @Autowired
    protected RoleRepository roleRepository;
    @Autowired
    protected CategoryRepository categoryRepository;
    @Autowired
    protected ProductRepository productRepository;
    @Autowired
    protected ProductSizeRepository sizeRepository;
    @Autowired
    protected ProductColorRepository colorRepository;
    @Autowired
    protected ProductVariantRepository variantRepository;
    @Autowired
    protected InventoryRepository inventoryRepository;
    @Autowired
    protected OrderRepository orderRepository;
    @Autowired
    protected OrderItemRepository orderItemRepository;

    protected static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    protected User newUser() {
        User u = new User();
        u.setName("Test User");
        u.setEmail(unique("user") + "@example.test");
        u.setPasswordHash("$2a$12$placeholderplaceholderplaceholderplaceholderplaceholde");
        return userRepository.saveAndFlush(u);
    }

    protected User newUserWithRole(RoleName roleName) {
        User u = new User();
        u.setName("Role User");
        u.setEmail(unique("roleuser") + "@example.test");
        u.setPasswordHash("x");
        Role role = roleRepository.findByName(roleName).orElseThrow();
        u.getRoles().add(role);
        return userRepository.saveAndFlush(u);
    }

    protected Category seededCategory(String slug) {
        return categoryRepository.findBySlug(slug).orElseThrow();
    }

    protected Product newProduct(String price, String mrp, ProductStatus status) {
        Product p = new Product();
        String u = unique("p");
        p.setName("Product " + u);
        p.setSlug(u);
        p.setSkuBase(u.toUpperCase());
        p.setCategory(seededCategory("kurtis"));
        p.setMrp(new BigDecimal(mrp));
        p.setSalePrice(new BigDecimal(price));
        p.setStatus(status);
        return productRepository.saveAndFlush(p);
    }

    protected Product newProduct() {
        return newProduct("999.00", "1299.00", ProductStatus.ACTIVE);
    }

    protected ProductSize size(String label) {
        return sizeRepository.findByLabelIgnoreCase(label).orElseThrow();
    }

    protected ProductColor color(String name) {
        return colorRepository.findByNameIgnoreCase(name).orElseThrow();
    }

    protected ProductVariant newVariant(Product product, String sizeLabel, String colorName) {
        ProductVariant v = new ProductVariant();
        v.setProduct(product);
        v.setSize(size(sizeLabel));
        v.setColor(color(colorName));
        v.setSku(unique("SKU").toUpperCase());
        return variantRepository.saveAndFlush(v);
    }

    protected Inventory newInventory(ProductVariant variant, int onHand, int reserved) {
        Inventory i = new Inventory();
        i.setVariant(variant);
        i.setOnHand(onHand);
        i.setReserved(reserved);
        return inventoryRepository.saveAndFlush(i);
    }

    protected Order newOrder(User user, OrderStatus status, Instant placedAt) {
        Order o = new Order();
        o.setOrderNumber("MD-" + unique("T").toUpperCase());
        o.setUser(user);
        o.setStatus(status);
        o.setPaymentMethod(PaymentMethod.COD);
        o.setPaymentStatus(PaymentStatus.COD_PENDING);
        o.setSubtotal(new BigDecimal("1000.00"));
        o.setTotalAmount(new BigDecimal("1049.00"));
        o.setShipFullName("Test Buyer");
        o.setShipPhone("9999999999");
        o.setShipLine1("1 Test Street");
        o.setShipCity("Pune");
        o.setShipState("Maharashtra");
        o.setShipPincode("411001");
        o.setCustomerEmail(user.getEmail());
        o.setPlacedAt(placedAt);
        return orderRepository.saveAndFlush(o);
    }

    protected OrderItem newOrderItem(Order order, ProductVariant variant, int qty) {
        OrderItem oi = new OrderItem();
        oi.setOrder(order);
        oi.setVariant(variant);
        oi.setProduct(variant.getProduct());
        oi.setProductName(variant.getProduct().getName());
        oi.setSku(variant.getSku());
        oi.setUnitPrice(new BigDecimal("500.00"));
        oi.setMrp(new BigDecimal("600.00"));
        oi.setQuantity(qty);
        oi.setLineTotal(new BigDecimal("500.00").multiply(BigDecimal.valueOf(qty)));
        return orderItemRepository.saveAndFlush(oi);
    }
}
