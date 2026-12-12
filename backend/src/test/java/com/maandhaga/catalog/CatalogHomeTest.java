package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Banner;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.CollectionProduct;
import com.maandhaga.entity.HomepageSection;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.entity.Testimonial;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.BannerRepository;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.HomepageSectionRepository;
import com.maandhaga.repository.ProductCollectionRepository;
import com.maandhaga.repository.TestimonialRepository;

/**
 * GET /home straight from the schema repositories. All edits happen in the test transaction (rolled back), so
 * the seeded homepage sections are reconfigured safely.
 */
@Transactional
class CatalogHomeTest extends AbstractCatalogTest {

    @Autowired BannerRepository bannerRepository;
    @Autowired HomepageSectionRepository sectionRepository;
    @Autowired ProductCollectionRepository collectionRepository;
    @Autowired CollectionProductRepository collectionProductRepository;
    @Autowired TestimonialRepository testimonialRepository;

    private String tag;
    private Category homeCategory;
    private Product best;
    private Product festive;
    private Product fresh;
    private Product draft;

    @BeforeEach
    void fixtures() {
        tag = random();
        homeCategory = newCategory("Home Cat", null, true);
        homeCategory.setShowOnHome(true);
        homeCategory.setSortOrder(1);
        categoryRepository.save(homeCategory);
        best = newProduct(homeCategory, "Best " + tag, "1000", "800", p -> p.setSoldCount(999_000));
        newVariant(best, "M", "Red", 5);
        newImage(best, "/placeholders/product-1.svg", 0, true);
        festive = newProduct(homeCategory, "Festive " + tag, "5000", "4000", p -> {
            p.setFestive(true);
            p.setSoldCount(999_001);
        });
        newVariant(festive, "M", "Gold", 5);
        fresh = newProduct(homeCategory, "Fresh " + tag, "700", "600", p -> p.setNewArrival(true));
        newVariant(fresh, "S", "Blue", 5);
        draft = newProduct(homeCategory, "Draft " + tag, "700", "600", p -> {
            p.setNewArrival(true);
            p.setFestive(true);
            p.setSoldCount(999_002);
            p.setStatus(ProductStatus.DRAFT);
        });
        for (HomepageSection s : sectionRepository.findAll()) {
            s.setVisible(true);
        }
        sectionRepository.flush();
    }

    private Banner banner(BannerPlacement placement, String title, boolean active, Instant starts, Instant ends,
            int order) {
        Banner b = new Banner();
        b.setPlacement(placement);
        b.setTitle(title);
        b.setImageUrl("/placeholders/hero-1.svg");
        b.setActive(active);
        b.setStartsAt(starts);
        b.setEndsAt(ends);
        b.setSortOrder(order);
        b.setCta1Label("Shop Now");
        b.setCta1Url("/shop");
        return bannerRepository.save(b);
    }

    private JsonNode home() throws Exception {
        return data(mvc.perform(get("/api/v1/home")).andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true)).andReturn());
    }

    private JsonNode section(JsonNode home, String key) {
        for (JsonNode s : home.get("sections")) {
            if (s.get("key").asText().equals(key)) {
                return s;
            }
        }
        return null;
    }

    @Test
    void homeIsPublicAndListsSectionsInConfiguredOrder() throws Exception {
        HomepageSection festiveSection = sectionRepository.findBySectionKey("festive").orElseThrow();
        festiveSection.setSortOrder(1);
        sectionRepository.saveAndFlush(festiveSection);

        JsonNode home = home();
        List<String> keys = new ArrayList<>();
        for (JsonNode s : home.get("sections")) {
            keys.add(s.get("key").asText());
            assertThat(s.has("title")).isTrue();
            assertThat(s.has("data")).isTrue();
            assertThat(s.has("config")).isTrue();
            assertThat(s.has("sortOrder")).isTrue();
        }
        assertThat(keys).first().isEqualTo("festive");
        assertThat(keys).contains("categories", "new_arrivals", "best_sellers", "collections", "testimonials",
                "newsletter");
        assertThat(home.has("heroBanners")).isTrue();
        assertThat(home.has("festiveBanners")).isTrue();
        assertThat(home.has("promoBanners")).isTrue();
    }

    @Test
    void hiddenSectionsAreLeftOut() throws Exception {
        HomepageSection s = sectionRepository.findBySectionKey("testimonials").orElseThrow();
        s.setVisible(false);
        sectionRepository.saveAndFlush(s);
        assertThat(section(home(), "testimonials")).isNull();
        assertThat(section(home(), "categories")).isNotNull();
    }

    @Test
    void bannersAreFilteredByPlacementActiveFlagAndSchedule() throws Exception {
        Instant now = Instant.now();
        Banner live = banner(BannerPlacement.HERO, "Live " + tag, true, null, null, 1);
        banner(BannerPlacement.HERO, "Inactive " + tag, false, null, null, 2);
        banner(BannerPlacement.HERO, "Expired " + tag, true, now.minus(Duration.ofDays(5)), now.minus(Duration.ofDays(1)), 3);
        banner(BannerPlacement.HERO, "Future " + tag, true, now.plus(Duration.ofDays(1)), null, 4);
        Banner scheduled = banner(BannerPlacement.HERO, "Scheduled " + tag, true, now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofDays(1)), 5);
        banner(BannerPlacement.PROMO, "Promo " + tag, true, null, null, 1);
        banner(BannerPlacement.FESTIVE, "Festival " + tag, true, null, null, 1);

        JsonNode home = home();
        List<String> hero = new ArrayList<>();
        home.get("heroBanners").forEach(b -> hero.add(b.get("title").asText()));
        assertThat(hero).contains(live.getTitle(), scheduled.getTitle());
        assertThat(hero).noneMatch(t -> t.contains("Inactive " + tag) || t.contains("Expired " + tag)
                || t.contains("Future " + tag) || t.contains("Promo " + tag) || t.contains("Festival " + tag));
        assertThat(hero.indexOf(live.getTitle())).isLessThan(hero.indexOf(scheduled.getTitle()));

        JsonNode first = null;
        for (JsonNode b : home.get("heroBanners")) {
            if (b.get("title").asText().equals(live.getTitle())) {
                first = b;
            }
        }
        assertThat(first.get("placement").asText()).isEqualTo("HERO");
        assertThat(first.get("imageUrl").asText()).isEqualTo("/placeholders/hero-1.svg");
        assertThat(first.get("cta1Label").asText()).isEqualTo("Shop Now");
        assertThat(first.get("textPosition").asText()).isEqualTo("LEFT");

        assertThat(home.get("promoBanners").toString()).contains("Promo " + tag);
        assertThat(home.get("festiveBanners").toString()).contains("Festival " + tag);
        JsonNode festiveData = section(home, "festive").get("data");
        assertThat(festiveData.get("banners").toString()).contains("Festival " + tag);
    }

    @Test
    void productSectionsUseActiveProductsOnly() throws Exception {
        JsonNode home = home();

        JsonNode bestData = section(home, "best_sellers").get("data");
        assertThat(bestData.get(0).get("slug").asText()).as("highest sold_count first").isEqualTo(festive.getSlug());
        assertThat(bestData.get(1).get("slug").asText()).isEqualTo(best.getSlug());
        assertThat(bestData.toString()).doesNotContain(draft.getSlug());
        assertThat(bestData.size()).isLessThanOrEqualTo(8);
        assertThat(bestData.get(1).get("imageUrl").asText()).isEqualTo("/placeholders/product-1.svg");
        assertThat(bestData.get(1).get("price").decimalValue()).isEqualByComparingTo("800");

        JsonNode festiveData = section(home, "festive").get("data");
        assertThat(festiveData.get("products").get(0).get("slug").asText()).isEqualTo(festive.getSlug());
        assertThat(festiveData.get("products").toString()).doesNotContain(draft.getSlug());

        JsonNode arrivals = section(home, "new_arrivals").get("data");
        assertThat(arrivals.toString()).contains(fresh.getSlug()).doesNotContain(draft.getSlug());
        assertThat(arrivals.size()).isLessThanOrEqualTo(8);
    }

    @Test
    void sectionLimitComesFromTheSectionConfig() throws Exception {
        HomepageSection s = sectionRepository.findBySectionKey("best_sellers").orElseThrow();
        s.setConfig("{\"limit\":1}");
        sectionRepository.saveAndFlush(s);
        JsonNode section = section(home(), "best_sellers");
        assertThat(section.get("data")).hasSize(1);
        assertThat(section.get("config").get("limit").asInt()).isEqualTo(1);
    }

    @Test
    void categoriesSectionShowsActiveHomeCategoriesWithCounts() throws Exception {
        Category hidden = newCategory("Hidden Home", null, false);
        hidden.setShowOnHome(true);
        categoryRepository.save(hidden);
        Category notOnHome = newCategory("Not on home", null, true);
        HomepageSection s = sectionRepository.findBySectionKey("categories").orElseThrow();
        s.setConfig("{\"limit\":24}");
        sectionRepository.saveAndFlush(s);

        JsonNode data = section(home(), "categories").get("data");
        JsonNode mine = null;
        for (JsonNode c : data) {
            assertThat(c.get("slug").asText()).isNotIn(hidden.getSlug(), notOnHome.getSlug());
            if (c.get("slug").asText().equals(homeCategory.getSlug())) {
                mine = c;
            }
        }
        assertThat(mine).isNotNull();
        assertThat(mine.get("productCount").asLong()).as("3 ACTIVE, the draft is not counted").isEqualTo(3);
        assertThat(mine.get("name").asText()).isEqualTo(homeCategory.getName());
    }

    @Test
    void collectionsCarryTheirActiveProductsInOrder() throws Exception {
        ProductCollection col = new ProductCollection();
        col.setName("Edit " + tag);
        col.setSlug("edit-" + tag);
        col.setDescription("A curated edit");
        col.setSortOrder(1);
        col = collectionRepository.save(col);
        ProductCollection hiddenCol = new ProductCollection();
        hiddenCol.setName("Off " + tag);
        hiddenCol.setSlug("off-" + tag);
        hiddenCol.setActive(false);
        collectionRepository.save(hiddenCol);
        addToCollection(col, fresh, 2);
        addToCollection(col, best, 1);
        addToCollection(col, draft, 0);

        HomepageSection s = sectionRepository.findBySectionKey("collections").orElseThrow();
        s.setConfig("{\"limit\":24}");
        sectionRepository.saveAndFlush(s);

        JsonNode collections = section(home(), "collections").get("data");
        JsonNode mine = null;
        for (JsonNode c : collections) {
            assertThat(c.get("slug").asText()).isNotEqualTo(hiddenCol.getSlug());
            if (c.get("slug").asText().equals(col.getSlug())) {
                mine = c;
            }
        }
        assertThat(mine).isNotNull();
        assertThat(mine.get("name").asText()).isEqualTo("Edit " + tag);
        JsonNode products = mine.get("products");
        assertThat(products).hasSize(2);
        assertThat(products.get(0).get("slug").asText()).isEqualTo(best.getSlug());
        assertThat(products.get(1).get("slug").asText()).isEqualTo(fresh.getSlug());
    }

    private void addToCollection(ProductCollection col, Product p, int order) {
        CollectionProduct cp = new CollectionProduct();
        cp.setCollection(col);
        cp.setProduct(p);
        cp.setSortOrder(order);
        collectionProductRepository.save(cp);
    }

    @Test
    void testimonialsSectionListsActiveTestimonials() throws Exception {
        Testimonial on = testimonial("Priya " + tag, true, 1);
        Testimonial off = testimonial("Hidden " + tag, false, 2);
        HomepageSection s = sectionRepository.findBySectionKey("testimonials").orElseThrow();
        s.setConfig("{\"limit\":24}");
        sectionRepository.saveAndFlush(s);

        JsonNode data = section(home(), "testimonials").get("data");
        assertThat(data.toString()).contains(on.getCustomerName()).doesNotContain(off.getCustomerName());
        JsonNode mine = null;
        for (JsonNode t : data) {
            if (t.get("customerName").asText().equals(on.getCustomerName())) {
                mine = t;
            }
        }
        assertThat(mine.get("quote").asText()).isEqualTo("Beautiful fabric");
        assertThat(mine.get("rating").asInt()).isEqualTo(5);
        assertThat(mine.get("location").asText()).isEqualTo("Chennai");
    }

    private Testimonial testimonial(String name, boolean active, int order) {
        Testimonial t = new Testimonial();
        t.setCustomerName(name);
        t.setLocation("Chennai");
        t.setQuote("Beautiful fabric");
        t.setRating(5);
        t.setActive(active);
        t.setSortOrder(order);
        return testimonialRepository.save(t);
    }

    @Test
    void newsletterSectionHasEmptyData() throws Exception {
        JsonNode section = section(home(), "newsletter");
        assertThat(section.get("data").isObject()).isTrue();
        assertThat(section.get("data")).isEmpty();
        assertThat(section.get("title").asText()).isNotBlank();
    }
}
