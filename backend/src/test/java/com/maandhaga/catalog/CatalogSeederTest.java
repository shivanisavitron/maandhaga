package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.seed.ProductDevDataSeeder;
import com.maandhaga.service.InventoryService;

/**
 * The seeder is a dev-profile bean, so the test builds it by hand with the real repositories. Everything runs in
 * the test transaction (the seeder's own TransactionTemplate joins it) and is rolled back.
 */
@Transactional
class CatalogSeederTest extends AbstractCatalogTest {

    @Autowired InventoryService inventoryService;
    @Autowired PlatformTransactionManager transactionManager;

    private ProductDevDataSeeder seeder() {
        return new ProductDevDataSeeder(productRepository, categoryRepository, sizeRepository, colorRepository,
                variantRepository, imageRepository, inventoryService, new TransactionTemplate(transactionManager));
    }

    private Set<Long> productIds() {
        Set<Long> ids = new HashSet<>();
        productRepository.findAll().forEach(p -> ids.add(p.getId()));
        return ids;
    }

    @Test
    void seedsARealisticCatalogAndIsIdempotent() {
        long productsBefore = productRepository.count();
        ProductDevDataSeeder seeder = seeder();

        int created = seeder.seed();
        assertThat(created).isEqualTo(24);
        assertThat(productRepository.count()).isEqualTo(productsBefore + 24);
        long variants = variantRepository.count();
        long inventoryRows = inventoryRepository.count();
        long images = imageRepository.count();

        assertThat(seeder.seed()).as("second run creates nothing").isZero();
        assertThat(seeder.seed()).isZero();
        assertThat(productRepository.count()).isEqualTo(productsBefore + 24);
        assertThat(variantRepository.count()).isEqualTo(variants);
        assertThat(inventoryRepository.count()).isEqualTo(inventoryRows);
        assertThat(imageRepository.count()).isEqualTo(images);
    }

    @Test
    void seededProductsAreCompleteAndSpreadOverAllCategories() throws Exception {
        Set<Long> before = productIds();
        seeder().seed();
        List<Product> seeded = productRepository.findAll().stream()
                .filter(p -> !before.contains(p.getId()))
                .toList();
        assertThat(seeded).hasSize(24);

        Set<Long> categories = new HashSet<>();
        Set<Integer> soldCounts = new HashSet<>();
        int featured = 0;
        int newArrivals = 0;
        int festive = 0;
        for (Product p : seeded) {
            assertThat(p.getStatus()).isEqualTo(ProductStatus.ACTIVE);
            assertThat(p.getMrp()).as(p.getName()).isGreaterThan(p.getSalePrice());
            assertThat(p.getDiscountPct()).as(p.getName()).isPositive();
            assertThat(p.getFabric()).isNotBlank();
            assertThat(p.getCareInstructions()).isNotBlank();
            assertThat(p.getDescription()).isNotBlank();
            categories.add(p.getCategory().getId());
            soldCounts.add(p.getSoldCount());
            featured += p.isFeatured() ? 1 : 0;
            newArrivals += p.isNewArrival() ? 1 : 0;
            festive += p.isFestive() ? 1 : 0;

            List<ProductImage> images = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(p.getId());
            assertThat(images).as(p.getName() + " images").hasSizeBetween(2, 3);
            assertThat(images.stream().filter(ProductImage::isPrimary)).hasSize(1);
            for (ProductImage image : images) {
                assertThat(image.getUrl()).matches("/placeholders/(product-([1-9]|1[0-2])\\.svg|look-([1-9]|1[0-9]|2[0-2])\\.jpg)");
                String file = image.getUrl().substring("/placeholders/".length());
                assertThat(new ClassPathResource("static/placeholders/" + file).exists())
                        .as(file + " exists").isTrue();
            }
            List<ProductVariant> variants = variantRepository.findByProductIdOrderByIdAsc(p.getId());
            assertThat(variants).as(p.getName() + " variants").isNotEmpty();
            for (ProductVariant v : variants) {
                assertThat(inventoryRepository.findByVariantId(v.getId())).as(v.getSku()).isPresent();
            }
        }
        assertThat(categories).as("all 8 seeded categories are used").hasSize(8);
        assertThat(soldCounts.size()).as("varied sold counts").isGreaterThan(15);
        assertThat(featured).isBetween(3, 12);
        assertThat(newArrivals).isBetween(3, 12);
        assertThat(festive).isBetween(3, 12);
        for (Category c : categoryRepository.findByParentIsNullOrderBySortOrderAscNameAsc()) {
            if (c.getSlug().equals("kurtis")) {
                assertThat(c.getImageUrl()).isEqualTo("/placeholders/category-kurtis.jpg");
            }
        }
    }

    @Test
    void seededStockIncludesLowStockAndAnOutOfStockVariant() {
        Set<Long> before = productIds();
        seeder().seed();
        List<Long> seededVariantIds = variantRepository.findAll().stream()
                .filter(v -> !before.contains(v.getProduct().getId()))
                .map(ProductVariant::getId)
                .toList();
        int zero = 0;
        int low = 0;
        for (Long id : seededVariantIds) {
            Inventory inv = inventoryRepository.findByVariantId(id).orElseThrow();
            assertThat(inv.getOnHand()).isGreaterThanOrEqualTo(0);
            assertThat(inv.getReserved()).isZero();
            zero += inv.getOnHand() == 0 ? 1 : 0;
            low += inv.getOnHand() > 0 && inv.getOnHand() <= 5 ? 1 : 0;
        }
        assertThat(zero).as("exactly one out-of-stock variant").isEqualTo(1);
        assertThat(low).as("some low-stock variants").isGreaterThanOrEqualTo(3);
        assertThat(inventoryRepository.findLowStock(5, org.springframework.data.domain.PageRequest.of(0, 500))
                .getTotalElements()).isGreaterThanOrEqualTo(low);
    }

}
