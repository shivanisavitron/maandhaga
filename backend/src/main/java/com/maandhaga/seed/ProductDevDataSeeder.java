package com.maandhaga.seed;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Category;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.InventoryService;
import com.maandhaga.util.MoneyUtil;
import com.maandhaga.util.SkuGenerator;
import com.maandhaga.util.SlugUtil;

/**
 * Development sample catalog: about 24 products over the seeded categories with sizes, colours, stock,
 * placeholder images, flags and sold counts. Runs only in the {@code dev} profile, after Flyway (an
 * ApplicationRunner starts after the context, hence the migrations, is ready) and before other dev seeders
 * (collections need products). Idempotent per product slug: existing products are never touched or duplicated.
 * Sample data lives here only; the storefront reads everything from the database.
 */
@Component
@Profile("dev")
@Order(20)
public class ProductDevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ProductDevDataSeeder.class);

    private static final String COTTON_CARE = "Machine wash cold with like colours. Do not bleach. Dry in shade. "
            + "Iron on medium heat.";
    private static final String SILK_CARE = "Dry clean only. Store folded in a muslin cloth. Avoid direct sunlight "
            + "and perfume contact.";
    private static final String DELICATE_CARE = "Hand wash separately in cold water with mild detergent. Do not wring. "
            + "Dry in shade. Iron on low heat.";

    private static final String[] KURTI_SIZES = {"XS", "S", "M", "L", "XL", "XXL"};
    private static final String[] SET_SIZES = {"S", "M", "L", "XL"};
    private static final String[] FREE = {"FREE"};

    /** flags: F featured, N new arrival, V festive. imgs are numbers of /placeholders/product-N.svg (1..12), or 101..116 for the real photos /placeholders/look-N.jpg. */
    private record Seed(String name, String category, int mrp, int sale, String fabric, String care, String flags,
            int sold, int[] imgs, String[] sizes, String[] colors, String description) {
    }

    private static final List<Seed> SEEDS = List.of(
            new Seed("Jaipur Block Print Cotton Kurti", "kurtis", 1499, 999, "Pure cotton", COTTON_CARE, "F", 120,
                    new int[] {102, 109}, KURTI_SIZES, new String[] {"Mustard", "Teal"},
                    "A breezy straight-cut kurti hand block printed in Jaipur, with a relaxed fit for long days."),
            new Seed("Chikankari Straight Kurti", "kurtis", 2299, 1699, "Cotton blend", DELICATE_CARE, "N", 95,
                    new int[] {103, 108}, KURTI_SIZES, new String[] {"Ivory", "Peach"},
                    "Fine chikankari embroidery on a soft cotton blend, finished with delicate buttons at the neck."),
            new Seed("Anarkali Embroidered Kurti", "kurtis", 2799, 1999, "Rayon", DELICATE_CARE, "", 80,
                    new int[] {110, 109}, KURTI_SIZES, new String[] {"Maroon", "Navy"},
                    "A flowing anarkali kurti with tonal thread embroidery on the yoke and cuffs."),
            new Seed("Cotton Straight Suit Set", "ethnic-suits", 2999, 2199, "Cotton", COTTON_CARE, "N", 60,
                    new int[] {107, 101}, SET_SIZES, new String[] {"Green", "Pink"},
                    "Three-piece straight suit set with a printed kurta, matching bottom and a soft mul dupatta."),
            new Seed("Palazzo Suit with Dupatta", "ethnic-suits", 3499, 2599, "Rayon blend", DELICATE_CARE, "F", 70,
                    new int[] {108, 103}, SET_SIZES, new String[] {"Navy", "Peach"},
                    "A kurta, wide-leg palazzo and dupatta set that moves beautifully and packs light."),
            new Seed("Silk Blend Salwar Suit", "ethnic-suits", 4499, 3299, "Silk blend", SILK_CARE, "V", 40,
                    new int[] {109, 102}, SET_SIZES, new String[] {"Maroon", "Gold"},
                    "A richly woven silk blend salwar suit with a contrast border dupatta for festive evenings."),
            new Seed("Ethnic Maxi Dress", "dresses", 2999, 2199, "Cotton", COTTON_CARE, "N", 55,
                    new int[] {109, 110}, SET_SIZES, new String[] {"Olive", "Navy"},
                    "A floor-length ethnic maxi with a tiered skirt and side pockets, easy to dress up or down."),
            new Seed("Block Print A-line Dress", "dresses", 2499, 1799, "Cotton", COTTON_CARE, "", 35,
                    new int[] {110, 109}, SET_SIZES, new String[] {"Pink", "Blue"},
                    "An A-line dress in hand block printed cotton with three-quarter sleeves."),
            new Seed("Indo-Western Fusion Dress", "dresses", 3299, 2499, "Crepe", DELICATE_CARE, "F", 30,
                    new int[] {101, 109}, SET_SIZES, new String[] {"Black", "Teal"},
                    "A fusion dress with an asymmetric hem and traditional embroidered neckline."),
            new Seed("Kurta Palazzo Co-ord Set", "co-ord-sets", 3199, 2399, "Cotton linen", COTTON_CARE, "N", 50,
                    new int[] {108, 103}, SET_SIZES, new String[] {"Beige", "Lavender"},
                    "A matching kurta and palazzo co-ord in a cool cotton linen weave."),
            new Seed("Printed Co-ord Set", "co-ord-sets", 2699, 1899, "Rayon", DELICATE_CARE, "", 45,
                    new int[] {102, 107}, SET_SIZES, new String[] {"Yellow", "Teal"},
                    "A playful printed co-ord set: a short kurta with straight pants, ready for brunch or work."),
            new Seed("Embroidered Festive Co-ord", "co-ord-sets", 4999, 3799, "Chanderi", SILK_CARE, "FV", 25,
                    new int[] {101, 108}, SET_SIZES, new String[] {"Gold", "Maroon"},
                    "A chanderi co-ord with zari buttis and a gently flared kurta, made for celebrations."),
            new Seed("Banarasi Silk Saree", "sarees", 8999, 6499, "Banarasi silk", SILK_CARE, "V", 28,
                    new int[] {115, 113}, FREE, new String[] {"Maroon", "Gold", "Green"},
                    "A handwoven Banarasi silk saree with a rich zari pallu and a matching blouse piece."),
            new Seed("Chanderi Cotton Saree", "sarees", 4499, 3299, "Chanderi cotton", DELICATE_CARE, "F", 33,
                    new int[] {111, 112}, FREE, new String[] {"Peach", "Teal"},
                    "A lightweight chanderi cotton saree with a subtle sheen and a woven border."),
            new Seed("Linen Saree with Zari Border", "sarees", 3999, 2899, "Linen", DELICATE_CARE, "N", 22,
                    new int[] {116, 111}, FREE, new String[] {"Beige", "Navy"},
                    "A crisp linen saree finished with a slim zari border; an easy drape for the office."),
            new Seed("Zari Festive Kurta Set", "festive-collection", 5999, 4499, "Silk blend", SILK_CARE, "FV", 62,
                    new int[] {104, 107}, SET_SIZES, new String[] {"Maroon", "Mustard"},
                    "A festive kurta set with zari work, a tailored fit and a coordinated dupatta."),
            new Seed("Embroidered Festive Anarkali", "festive-collection", 7499, 5499, "Georgette", SILK_CARE, "V", 48,
                    new int[] {110, 105}, SET_SIZES, new String[] {"Navy", "Red"},
                    "A floor-skimming georgette anarkali with sequin and thread embroidery."),
            new Seed("Brocade Lehenga Set", "festive-collection", 12999, 9499, "Brocade", SILK_CARE, "NV", 15,
                    new int[] {106, 110}, SET_SIZES, new String[] {"Red", "Gold"},
                    "A brocade lehenga with an embroidered blouse and net dupatta for weddings and receptions."),
            new Seed("Everyday Cotton Kurti", "everyday-ethnic-wear", 999, 699, "Cotton", COTTON_CARE, "", 210,
                    new int[] {103, 109}, KURTI_SIZES, new String[] {"Blue", "Grey", "White"},
                    "A simple, comfortable cotton kurti that washes well and wears even better."),
            new Seed("Daily Wear Cotton Suit", "everyday-ethnic-wear", 1799, 1299, "Cotton", COTTON_CARE, "", 150,
                    new int[] {102, 108}, SET_SIZES, new String[] {"Green", "Pink"},
                    "A no-fuss cotton suit set for everyday wear, with a soft dupatta."),
            new Seed("Soft Cotton Straight Kurti", "everyday-ethnic-wear", 1299, 899, "Cotton", COTTON_CARE, "N", 130,
                    new int[] {101, 107}, KURTI_SIZES, new String[] {"Peach", "Beige"},
                    "A soft straight kurti with side slits and a neat round neck."),
            new Seed("Banarasi Silk Royal Blue Saree", "sarees", 7999, 5999, "Banarasi silk", SILK_CARE, "FV", 58,
                    new int[] {113, 115}, FREE, new String[] {"Navy", "Gold"},
                    "A royal blue Banarasi silk saree with a wide silver zari border and pallu, with a blouse piece."),
            new Seed("Organza Embroidered Party Saree", "sarees", 6499, 4799, "Organza", DELICATE_CARE, "N", 44,
                    new int[] {114, 112}, FREE, new String[] {"Maroon", "Gold"},
                    "A sheer organza saree with scattered embroidery and a scalloped border, made for evenings."),
            new Seed("Black Sequin Stripe Saree", "sarees", 4999, 3499, "Georgette with sequins", DELICATE_CARE, "N", 37,
                    new int[] {116, 114}, FREE, new String[] {"Black", "Gold"},
                    "A black georgette saree with a sequin stripe pallu and a contrast border."));

    /** Per-product stock of the first variants (index in SEEDS); later variants get the default formula. */
    private static final Map<Integer, int[]> STOCK_OVERRIDES = Map.of(
            2, new int[] {0, 18, 22, 25},          // Anarkali Embroidered Kurti: first variant out of stock
            5, new int[] {2, 3, 1, 4},             // Silk Blend Salwar Suit: low stock
            11, new int[] {4, 3, 5, 2},            // Embroidered Festive Co-ord: low stock
            17, new int[] {3, 2});                 // Brocade Lehenga Set: low stock

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductSizeRepository sizeRepository;
    private final ProductColorRepository colorRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductImageRepository imageRepository;
    private final InventoryService inventoryService;
    private final TransactionTemplate tx;

    public ProductDevDataSeeder(ProductRepository productRepository, CategoryRepository categoryRepository,
            ProductSizeRepository sizeRepository, ProductColorRepository colorRepository,
            ProductVariantRepository variantRepository, ProductImageRepository imageRepository,
            InventoryService inventoryService, TransactionTemplate tx) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.sizeRepository = sizeRepository;
        this.colorRepository = colorRepository;
        this.variantRepository = variantRepository;
        this.imageRepository = imageRepository;
        this.inventoryService = inventoryService;
        this.tx = tx;
    }

    @Override
    public void run(ApplicationArguments args) {
        int created = seed();
        if (created > 0) {
            log.info("Dev catalog seeded: {} sample product(s) created", created);
        }
    }

    /** Creates the sample products that do not exist yet (by slug). Returns how many were created. */
    public int seed() {
        Integer created = tx.execute(status -> {
            fillCategoryImages();
            int count = 0;
            for (int i = 0; i < SEEDS.size(); i++) {
                if (create(SEEDS.get(i), i)) {
                    count++;
                }
            }
            return count;
        });
        return created == null ? 0 : created;
    }

    private void fillCategoryImages() {
        for (Category c : categoryRepository.findAllByOrderBySortOrderAscNameAsc()) {
            if (c.getImageUrl() == null || c.getImageUrl().isBlank()) {
                c.setImageUrl("/placeholders/category-" + c.getSlug() + ".jpg");
                categoryRepository.save(c);
            }
        }
    }

    private boolean create(Seed s, int index) {
        String slug = SlugUtil.slugify(s.name());
        if (productRepository.existsBySlug(slug)) {
            return false;
        }
        Category category = categoryRepository.findBySlug(s.category()).orElse(null);
        if (category == null) {
            log.warn("Skipping seed product '{}': category '{}' does not exist", s.name(), s.category());
            return false;
        }
        Product p = new Product();
        p.setName(s.name());
        p.setSlug(slug);
        p.setSkuBase(uniqueSkuBase(category.getName()));
        p.setDescription(s.description());
        p.setFabric(s.fabric());
        p.setCareInstructions(s.care());
        p.setCategory(category);
        p.setMrp(MoneyUtil.of(s.mrp()));
        p.setSalePrice(MoneyUtil.of(s.sale()));
        p.setDiscountPct(MoneyUtil.discountPercent(BigDecimal.valueOf(s.mrp()), BigDecimal.valueOf(s.sale())));
        p.setStatus(ProductStatus.ACTIVE);
        p.setFeatured(s.flags().contains("F"));
        p.setNewArrival(s.flags().contains("N"));
        p.setFestive(s.flags().contains("V"));
        p.setSoldCount(s.sold());
        p = productRepository.save(p);

        for (int k = 0; k < s.imgs().length; k++) {
            ProductImage image = new ProductImage();
            image.setProduct(p);
            int img = s.imgs()[k];
            image.setUrl(img >= 101 ? "/placeholders/look-" + (img - 100) + ".jpg" : "/placeholders/product-" + img + ".svg");
            image.setAltText(s.name() + " - view " + (k + 1));
            image.setSortOrder(k);
            image.setPrimary(k == 0);
            imageRepository.save(image);
        }

        int[] stocks = STOCK_OVERRIDES.get(index);
        int variantIndex = 0;
        for (String sizeLabel : s.sizes()) {
            ProductSize size = sizeRepository.findByLabelIgnoreCase(sizeLabel).orElse(null);
            for (String colorName : s.colors()) {
                ProductColor color = colorRepository.findByNameIgnoreCase(colorName).orElse(null);
                if (size == null || color == null) {
                    continue;
                }
                ProductVariant v = new ProductVariant();
                v.setProduct(p);
                v.setSize(size);
                v.setColor(color);
                v.setSku(SkuGenerator.variantSku(p.getSkuBase(), size.getLabel(), color.getName()));
                v.setActive(true);
                v = variantRepository.save(v);
                int stock = stocks != null && variantIndex < stocks.length ? stocks[variantIndex]
                        : 20 + (variantIndex * 7 + index * 3) % 25;
                inventoryService.initialize(v, stock, null);
                variantIndex++;
            }
        }
        return true;
    }

    private String uniqueSkuBase(String categoryName) {
        List<String> tried = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            String candidate = SkuGenerator.productBase(categoryName);
            if (!productRepository.existsBySkuBase(candidate)) {
                return candidate;
            }
            tried.add(candidate);
        }
        throw new IllegalStateException("Could not generate a unique SKU base, tried " + tried);
    }
}
