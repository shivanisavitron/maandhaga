package com.maandhaga.seed;

import java.util.Comparator;
import java.util.List;
import java.util.function.Predicate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Banner;
import com.maandhaga.entity.CollectionProduct;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.entity.Testimonial;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.TextPosition;
import com.maandhaga.repository.BannerRepository;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.ProductCollectionRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.TestimonialRepository;
import com.maandhaga.service.cms.SiteConfigService;

/**
 * Development sample content: two hero banners and a festive banner (hero copy is the brand headline, sub-heading
 * and CTAs from the plan), six testimonials and three collections with products attached. Runs only in the
 * {@code dev} profile, after the product seeder ({@code @Order(20)}) so collections can be filled. Idempotent:
 * banners are matched by placement and title, testimonials by customer name, collections by slug, and a
 * collection that has no products yet receives them on any later run (products may be added after the first run).
 * Images are the bundled placeholders; the SUPER_ADMIN replaces everything from the admin panel.
 */
@Component
@Profile("dev")
@Order(30)
public class CmsDevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CmsDevDataSeeder.class);

    static final String HEADLINE = "Elegance Woven in Tradition.";
    static final String SUBHEADING = "Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.";
    private static final int MAX_PRODUCTS_PER_COLLECTION = 8;

    private record BannerSeed(BannerPlacement placement, String title, String subtitle, String cta1Label,
            String cta1Url, String cta2Label, String cta2Url, String image, String mobileImage,
            TextPosition position) {
    }

    private record TestimonialSeed(String name, String location, String quote, int rating, String avatar) {
    }

    private record CollectionSeed(String slug, String name, String description, String image,
            Predicate<Product> rule) {
    }

    private static final List<BannerSeed> BANNERS = List.of(
            new BannerSeed(BannerPlacement.HERO, HEADLINE, SUBHEADING, "Shop Now", "/shop", "Explore Collection",
                    "/shop?sort=newest", "/placeholders/hero-1.svg", "/placeholders/hero-mobile.svg",
                    TextPosition.LEFT),
            new BannerSeed(BannerPlacement.HERO, "Everyday Elegance",
                    "Soft cottons and easy silhouettes for the days that matter.", "Shop Now",
                    "/shop?category=everyday-ethnic-wear", "Explore Collection", "/shop?category=kurtis",
                    "/placeholders/hero-2.svg", "/placeholders/hero-mobile.svg", TextPosition.RIGHT),
            new BannerSeed(BannerPlacement.FESTIVE, "The Festive Edit",
                    "Zari, silk and statement pieces for every celebration.", "Shop Now",
                    "/shop?category=festive-collection", "Explore Collection", "/shop?sort=newest",
                    "/placeholders/festive.svg", "/placeholders/hero-mobile.svg", TextPosition.CENTER));

    private static final List<TestimonialSeed> TESTIMONIALS = List.of(
            new TestimonialSeed("Ananya Sharma", "Jaipur",
                    "The block print kurti is even prettier in person. The fabric is soft and the fit is perfect.",
                    5, "/placeholders/avatar-1.svg"),
            new TestimonialSeed("Meera Iyer", "Chennai",
                    "I ordered a silk blend suit for a wedding and received so many compliments. Delivery was quick.",
                    5, "/placeholders/avatar-2.svg"),
            new TestimonialSeed("Priya Nair", "Kochi",
                    "Lovely colours and neat stitching. The size guide was accurate, so no alterations were needed.",
                    4, "/placeholders/avatar-3.svg"),
            new TestimonialSeed("Kavya Reddy", "Hyderabad",
                    "My go-to for everyday kurtis. They wash well and the colours stay bright.",
                    5, "/placeholders/avatar-4.svg"),
            new TestimonialSeed("Sneha Patel", "Ahmedabad",
                    "The festive co-ord set looked exactly like the photos. Packaging was careful and elegant.",
                    5, "/placeholders/avatar-5.svg"),
            new TestimonialSeed("Ritu Verma", "Lucknow",
                    "Easy exchange when I needed a different size. Genuinely helpful customer care.",
                    4, "/placeholders/avatar-6.svg"));

    private static final List<CollectionSeed> COLLECTIONS = List.of(
            new CollectionSeed("the-festive-edit", "The Festive Edit",
                    "Zari, silk and embroidery for weddings and celebrations.", "/placeholders/collection-1.svg",
                    Product::isFestive),
            new CollectionSeed("everyday-essentials", "Everyday Essentials",
                    "Comfortable cotton kurtis and suits for daily wear.", "/placeholders/collection-2.svg",
                    p -> p.getCategory() != null && ("everyday-ethnic-wear".equals(p.getCategory().getSlug())
                            || "kurtis".equals(p.getCategory().getSlug()))),
            new CollectionSeed("new-this-season", "New This Season",
                    "The latest arrivals, freshly curated.", "/placeholders/collection-3.svg",
                    Product::isNewArrival));

    private final BannerRepository bannerRepository;
    private final TestimonialRepository testimonialRepository;
    private final ProductCollectionRepository collectionRepository;
    private final CollectionProductRepository memberRepository;
    private final ProductRepository productRepository;
    private final SiteConfigService siteConfig;
    private final TransactionTemplate tx;

    public CmsDevDataSeeder(BannerRepository bannerRepository, TestimonialRepository testimonialRepository,
            ProductCollectionRepository collectionRepository, CollectionProductRepository memberRepository,
            ProductRepository productRepository, SiteConfigService siteConfig, TransactionTemplate tx) {
        this.bannerRepository = bannerRepository;
        this.testimonialRepository = testimonialRepository;
        this.collectionRepository = collectionRepository;
        this.memberRepository = memberRepository;
        this.productRepository = productRepository;
        this.siteConfig = siteConfig;
        this.tx = tx;
    }

    @Override
    public void run(ApplicationArguments args) {
        int created = seed();
        if (created > 0) {
            log.info("Dev CMS content seeded: {} new row(s)", created);
        }
    }

    /** Creates whatever sample content is missing and returns how many rows were created or filled. */
    public int seed() {
        Integer count = tx.execute(status -> {
            int n = seedBanners() + seedTestimonials() + seedCollections();
            if (n > 0) {
                siteConfig.evict();
            }
            return n;
        });
        return count == null ? 0 : count;
    }

    private int seedBanners() {
        int created = 0;
        for (BannerSeed s : BANNERS) {
            List<Banner> existing = bannerRepository.findByPlacementOrderBySortOrderAscIdAsc(s.placement());
            if (existing.stream().anyMatch(b -> s.title().equals(b.getTitle()))) {
                continue;
            }
            Banner b = new Banner();
            b.setPlacement(s.placement());
            b.setTitle(s.title());
            b.setSubtitle(s.subtitle());
            b.setCta1Label(s.cta1Label());
            b.setCta1Url(s.cta1Url());
            b.setCta2Label(s.cta2Label());
            b.setCta2Url(s.cta2Url());
            b.setImageUrl(s.image());
            b.setMobileImageUrl(s.mobileImage());
            b.setTextPosition(s.position());
            b.setSortOrder((existing.size() + 1) * 10);
            b.setActive(true);
            bannerRepository.save(b);
            created++;
        }
        return created;
    }

    private int seedTestimonials() {
        List<Testimonial> existing = testimonialRepository.findAllByOrderBySortOrderAscIdAsc();
        int created = 0;
        int order = existing.stream().mapToInt(Testimonial::getSortOrder).max().orElse(0);
        for (TestimonialSeed s : TESTIMONIALS) {
            if (existing.stream().anyMatch(t -> s.name().equals(t.getCustomerName()))) {
                continue;
            }
            Testimonial t = new Testimonial();
            t.setCustomerName(s.name());
            t.setLocation(s.location());
            t.setQuote(s.quote());
            t.setRating(s.rating());
            t.setAvatarUrl(s.avatar());
            order += 10;
            t.setSortOrder(order);
            t.setActive(true);
            testimonialRepository.save(t);
            created++;
        }
        return created;
    }

    private int seedCollections() {
        int changed = 0;
        List<Product> active = null; // loaded lazily: only needed when some collection has no products yet
        int order = collectionRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .mapToInt(ProductCollection::getSortOrder).max().orElse(0);
        for (CollectionSeed s : COLLECTIONS) {
            ProductCollection c = collectionRepository.findBySlug(s.slug()).orElse(null);
            if (c == null) {
                c = new ProductCollection();
                c.setSlug(s.slug());
                c.setName(s.name());
                c.setDescription(s.description());
                c.setImageUrl(s.image());
                order += 10;
                c.setSortOrder(order);
                c.setActive(true);
                c = collectionRepository.save(c);
                changed++;
            }
            if (memberRepository.countByCollectionId(c.getId()) == 0) {
                if (active == null) {
                    active = productRepository.findAll().stream()
                            .filter(p -> p.getStatus() == ProductStatus.ACTIVE)
                            .sorted(Comparator.comparingInt(Product::getSoldCount).reversed()
                                    .thenComparing(Product::getId))
                            .toList();
                }
                List<Product> picked = active.stream().filter(s.rule()).limit(MAX_PRODUCTS_PER_COLLECTION).toList();
                int position = 0;
                for (Product p : picked) {
                    CollectionProduct cp = new CollectionProduct();
                    cp.setCollection(c);
                    cp.setProduct(p);
                    position += 10;
                    cp.setSortOrder(position);
                    memberRepository.save(cp);
                }
                if (!picked.isEmpty()) {
                    changed++;
                }
            }
        }
        return changed;
    }
}
