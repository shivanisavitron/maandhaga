package com.maandhaga.catalog;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.function.Consumer;

import javax.imageio.ImageIO;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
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
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;
import com.maandhaga.util.MoneyUtil;

/** Shared fixtures for the catalog integration tests. Every created row uses a random suffix. */
abstract class AbstractCatalogTest extends AbstractIntegrationTest {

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
    @Autowired protected OrderItemRepository orderItemRepository;
    @Autowired protected UserRepository userRepository;

    protected static String random() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    protected Category newCategory(String name, Category parent, boolean active) {
        Category c = new Category();
        c.setName(name + " " + random());
        c.setSlug("cat-" + random());
        c.setParent(parent);
        c.setActive(active);
        c.setSortOrder(5);
        return categoryRepository.save(c);
    }

    protected Product newProduct(Category category, String name, String mrp, String sale, Consumer<Product> tweak) {
        Product p = new Product();
        p.setName(name);
        p.setSlug("p-" + random());
        p.setSkuBase("TST-" + random().toUpperCase());
        p.setCategory(category);
        p.setMrp(MoneyUtil.of(mrp));
        p.setSalePrice(MoneyUtil.of(sale));
        p.setDiscountPct(MoneyUtil.discountPercent(new BigDecimal(mrp), new BigDecimal(sale)));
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

    protected ProductImage newImage(Product p, String url, int order, boolean primary) {
        ProductImage i = new ProductImage();
        i.setProduct(p);
        i.setUrl(url);
        i.setAltText("alt " + order);
        i.setSortOrder(order);
        i.setPrimary(primary);
        return imageRepository.save(i);
    }

    /** A delivered order of the user containing one unit of the variant. */
    protected OrderItem newOrderItem(User user, ProductVariant variant, OrderStatus status) {
        Order o = new Order();
        o.setOrderNumber("MD-T" + random().toUpperCase());
        o.setUser(user);
        o.setStatus(status);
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
        o.setCustomerEmail(user.getEmail());
        o.setPlacedAt(Instant.now());
        if (status == OrderStatus.DELIVERED) {
            o.setDeliveredAt(Instant.now());
        }
        o = orderRepository.save(o);
        OrderItem item = new OrderItem();
        item.setOrder(o);
        item.setVariant(variant);
        item.setProduct(variant.getProduct());
        item.setProductName(variant.getProduct().getName());
        item.setSku(variant.getSku());
        item.setUnitPrice(variant.getProduct().getSalePrice());
        item.setMrp(variant.getProduct().getMrp());
        item.setQuantity(1);
        item.setLineTotal(variant.getProduct().getSalePrice());
        return orderItemRepository.save(item);
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected JsonNode data(MvcResult result) throws Exception {
        return body(result).get("data");
    }

    protected static byte[] png(int w, int h) {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < w; x++) {
            for (int y = 0; y < h; y++) {
                img.setRGB(x, y, (x * 7 + y * 13) & 0xFFFFFF);
            }
        }
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
