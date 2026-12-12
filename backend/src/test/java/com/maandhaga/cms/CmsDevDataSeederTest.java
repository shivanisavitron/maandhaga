package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Banner;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.BannerRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.ProductCollectionRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.TestimonialRepository;
import com.maandhaga.seed.CmsDevDataSeeder;
import com.maandhaga.util.MoneyUtil;

/**
 * The seeder is a dev-profile bean, so the test builds it by hand against the real repositories and runs it
 * inside the (rolled back) test transaction.
 */
class CmsDevDataSeederTest extends AbstractCmsApiTest {

    @Autowired BannerRepository bannerRepository;
    @Autowired TestimonialRepository testimonialRepository;
    @Autowired ProductCollectionRepository collectionRepository;
    @Autowired CollectionProductRepository memberRepository;
    @Autowired ProductRepository productRepository;
    @Autowired CategoryRepository categoryRepository;
    @Autowired PlatformTransactionManager transactionManager;

    private CmsDevDataSeeder seeder() {
        return new CmsDevDataSeeder(bannerRepository, testimonialRepository, collectionRepository, memberRepository,
                productRepository, siteConfig, new TransactionTemplate(transactionManager));
    }

    private Product festiveProduct() {
        Category c = new Category();
        c.setName("Seed Cat " + random());
        c.setSlug("seed-cat-" + random());
        c.setActive(true);
        c = categoryRepository.save(c);
        Product p = new Product();
        p.setName("Seed Festive " + random());
        p.setSlug("seed-fp-" + random());
        p.setSkuBase("SEED-" + random().toUpperCase());
        p.setCategory(c);
        p.setMrp(MoneyUtil.of(5000));
        p.setSalePrice(MoneyUtil.of(4000));
        p.setDiscountPct(BigDecimal.valueOf(20));
        p.setStatus(ProductStatus.ACTIVE);
        p.setFestive(true);
        return productRepository.save(p);
    }

    @Test
    void seedsBannersTestimonialsAndCollectionsAndIsIdempotent() {
        long banners = bannerRepository.count();
        long testimonials = testimonialRepository.count();
        long collections = collectionRepository.count();

        CmsDevDataSeeder seeder = seeder();
        int first = seeder.seed();
        assertThat(first).isPositive();

        List<Banner> hero = bannerRepository.findByPlacementOrderBySortOrderAscIdAsc(BannerPlacement.HERO);
        Banner main = hero.stream().filter(b -> "Elegance Woven in Tradition.".equals(b.getTitle())).findFirst()
                .orElseThrow();
        assertThat(main.getSubtitle())
                .isEqualTo("Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.");
        assertThat(main.getCta1Label()).isEqualTo("Shop Now");
        assertThat(main.getCta2Label()).isEqualTo("Explore Collection");
        assertThat(main.getImageUrl()).startsWith("/placeholders/");
        assertThat(main.getMobileImageUrl()).startsWith("/placeholders/");
        assertThat(hero.stream().filter(b -> b.getTitle() != null && b.getImageUrl().startsWith("/placeholders/"))
                .count()).isGreaterThanOrEqualTo(2);
        assertThat(bannerRepository.findByPlacementOrderBySortOrderAscIdAsc(BannerPlacement.FESTIVE)).isNotEmpty();
        assertThat(testimonialRepository.count() - testimonials).isLessThanOrEqualTo(6);
        assertThat(testimonialRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .filter(t -> t.getAvatarUrl() != null && t.getAvatarUrl().startsWith("/placeholders/avatar-"))
                .count()).isGreaterThanOrEqualTo(6);
        assertThat(collectionRepository.count() - collections).isLessThanOrEqualTo(3);
        for (String slug : List.of("the-festive-edit", "everyday-essentials", "new-this-season")) {
            assertThat(collectionRepository.findBySlug(slug)).isPresent();
        }

        long banners2 = bannerRepository.count();
        long testimonials2 = testimonialRepository.count();
        long collections2 = collectionRepository.count();
        assertThat(banners2).isGreaterThanOrEqualTo(banners);
        assertThat(seeder.seed()).isZero();
        assertThat(bannerRepository.count()).isEqualTo(banners2);
        assertThat(testimonialRepository.count()).isEqualTo(testimonials2);
        assertThat(collectionRepository.count()).isEqualTo(collections2);
    }

    @Test
    void emptyCollectionsReceiveProductsOnALaterRun() {
        CmsDevDataSeeder seeder = seeder();
        seeder.seed();
        ProductCollection festive = collectionRepository.findBySlug("the-festive-edit").orElseThrow();
        // simulate "products were not there yet": empty the membership, then add a festive product
        memberRepository.deleteByCollectionId(festive.getId());
        festiveProduct();
        assertThat(memberRepository.countByCollectionId(festive.getId())).isZero();

        assertThat(seeder.seed()).isPositive();
        assertThat(memberRepository.countByCollectionId(festive.getId())).isPositive();

        // a collection that already has products is left alone
        long count = memberRepository.countByCollectionId(festive.getId());
        assertThat(seeder.seed()).isZero();
        assertThat(memberRepository.countByCollectionId(festive.getId())).isEqualTo(count);
    }
}
