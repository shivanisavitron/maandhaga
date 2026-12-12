package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.enums.ProductStatus;

/** Public catalog endpoints, called anonymously (the security matrix makes GET /products/** public). */
@Transactional
class CatalogPublicApiTest extends AbstractCatalogTest {

    private String tag;
    private Category parent;
    private Category child;
    private Product silk;   // parent, 1500 (mrp 2000), M/Red stock 5 + L/Blue stock 0, sold 10
    private Product cotton; // child, 800 (mrp 1000), S/Red stock 3, sold 50
    private Product saree;  // parent, 2500 (mrp 3000), FREE/Gold stock 0, sold 5, description "handloom"
    private Product draft;  // parent, DRAFT

    @BeforeEach
    void fixtures() throws Exception {
        tag = "Zq" + random();
        parent = newCategory("Parent", null, true);
        child = newCategory("Child", parent, true);
        silk = newProduct(parent, tag + " Silk Kurti", "2000", "1500", p -> p.setSoldCount(10));
        newVariant(silk, "M", "Red", 5);
        newVariant(silk, "L", "Blue", 0);
        newImage(silk, "/placeholders/product-2.svg", 1, false);
        newImage(silk, "/placeholders/product-1.svg", 0, true);
        Thread.sleep(5);
        cotton = newProduct(child, tag + " Cotton Kurti", "1000", "800", p -> p.setSoldCount(50));
        newVariant(cotton, "S", "Red", 3);
        Thread.sleep(5);
        saree = newProduct(parent, tag + " Linen Saree", "3000", "2500", p -> {
            p.setSoldCount(5);
            p.setDescription("A handloom weave with a zari border");
            p.setFestive(true);
        });
        newVariant(saree, "FREE", "Gold", 0);
        draft = newProduct(parent, tag + " Draft Kurti", "900", "700", p -> p.setStatus(ProductStatus.DRAFT));
        newVariant(draft, "M", "Red", 9);
    }

    private JsonNode list(String query) throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/products?category=" + parent.getSlug() + query))
                .andExpect(status().isOk()).andReturn();
        return data(r);
    }

    private List<String> names(JsonNode page) {
        List<String> names = new ArrayList<>();
        page.get("items").forEach(n -> names.add(n.get("name").asText()));
        return names;
    }

    @Test
    void categoryFilterIncludesChildrenAndHidesDrafts() throws Exception {
        assertThat(names(list(""))).containsExactlyInAnyOrder(silk.getName(), cotton.getName(), saree.getName());

        MvcResult onlyChild = mvc.perform(get("/api/v1/products?category=" + child.getSlug()))
                .andExpect(status().isOk()).andReturn();
        assertThat(names(data(onlyChild))).containsExactly(cotton.getName());
    }

    @Test
    void unknownCategoryGivesAnEmptyPage() throws Exception {
        mvc.perform(get("/api/v1/products?category=does-not-exist-" + tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(0))
                .andExpect(jsonPath("$.data.totalItems").value(0));
    }

    @Test
    void priceRangeFiltersOnSalePrice() throws Exception {
        assertThat(names(list("&minPrice=900&maxPrice=1600"))).containsExactly(silk.getName());
        assertThat(names(list("&minPrice=2000"))).containsExactly(saree.getName());
        assertThat(names(list("&maxPrice=800"))).containsExactly(cotton.getName());
    }

    @Test
    void sizeAndColorFiltersMatchTheSameActiveVariant() throws Exception {
        assertThat(names(list("&size=M"))).containsExactly(silk.getName());
        assertThat(names(list("&size=l"))).containsExactly(silk.getName());
        assertThat(names(list("&size=M,S"))).containsExactlyInAnyOrder(silk.getName(), cotton.getName());
        assertThat(names(list("&color=red"))).containsExactlyInAnyOrder(silk.getName(), cotton.getName());
        assertThat(names(list("&color=Red&color=Gold"))).hasSize(3);
        assertThat(names(list("&size=M&color=Blue"))).as("M exists, Blue exists, but never on one variant").isEmpty();
        assertThat(names(list("&size=FREE&color=Gold"))).containsExactly(saree.getName());
    }

    @Test
    void inStockFilterRequiresAvailableStockOnTheMatchingVariant() throws Exception {
        assertThat(names(list("&inStock=true"))).containsExactlyInAnyOrder(silk.getName(), cotton.getName());
        assertThat(names(list("&size=L&inStock=true"))).as("L/Blue has no stock").isEmpty();
        assertThat(names(list("&size=M&inStock=true"))).containsExactly(silk.getName());
        assertThat(names(list("&inStock=false"))).as("false means no filter").hasSize(3);
    }

    @Test
    void sortsByNewestPriceAndPopularity() throws Exception {
        assertThat(names(list("&sort=newest"))).containsExactly(saree.getName(), cotton.getName(), silk.getName());
        assertThat(names(list("&sort=price_asc"))).containsExactly(cotton.getName(), silk.getName(), saree.getName());
        assertThat(names(list("&sort=price_desc"))).containsExactly(saree.getName(), silk.getName(), cotton.getName());
        assertThat(names(list("&sort=popular"))).containsExactly(cotton.getName(), silk.getName(), saree.getName());
        assertThat(names(list(""))).as("default sort is newest").containsExactly(saree.getName(), cotton.getName(),
                silk.getName());
    }

    @Test
    void invalidSortOrPriceRangeIsABadRequest() throws Exception {
        mvc.perform(get("/api/v1/products?sort=cheapest"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_SORT"));
        mvc.perform(get("/api/v1/products?minPrice=500&maxPrice=100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_PRICE_RANGE"));
    }

    @Test
    void paginatesAndClampsThePageSize() throws Exception {
        JsonNode first = list("&sort=price_asc&limit=2&page=0");
        assertThat(first.get("items")).hasSize(2);
        assertThat(first.get("totalItems").asLong()).isEqualTo(3);
        assertThat(first.get("totalPages").asInt()).isEqualTo(2);
        assertThat(first.get("page").asInt()).isZero();
        assertThat(first.get("size").asInt()).isEqualTo(2);

        JsonNode second = list("&sort=price_asc&limit=2&page=1");
        assertThat(names(second)).containsExactly(saree.getName());

        assertThat(list("&limit=1000").get("size").asInt()).isEqualTo(100);
        assertThat(list("&page=-4").get("page").asInt()).isZero();
    }

    @Test
    void searchMatchesEveryTokenInNameOrDescription() throws Exception {
        assertThat(names(search(tag.toLowerCase() + " cotton"))).containsExactly(cotton.getName());
        assertThat(names(search(tag))).as("all three active products carry the tag").hasSize(3);
        assertThat(names(search("handloom " + tag))).as("description match").containsExactly(saree.getName());
        assertThat(names(search("kur"))).as("partial word, any tag").contains(silk.getName(), cotton.getName());
        assertThat(names(search(tag + " nomatchtoken"))).isEmpty();
        assertThat(names(search(tag + " draft"))).as("drafts never match").isEmpty();
    }

    @Test
    void searchTreatsLikeWildcardsAsPlainCharacters() throws Exception {
        assertThat(names(search("%"))).isEmpty();
        assertThat(names(search("_"))).isEmpty();
    }

    @Test
    void searchRanksNameMatchesBeforeDescriptionMatches() throws Exception {
        Product a = newProduct(parent, tag + " Alpha", "500", "400", p -> p.setDescription("plain " + tag + "rank"));
        Product b = newProduct(parent, "Beta " + tag + "rank", "500", "400", p -> p.setSoldCount(1));
        MvcResult r = mvc.perform(get("/api/v1/products?q=" + tag + "rank")).andExpect(status().isOk()).andReturn();
        assertThat(names(data(r))).containsExactly(b.getName(), a.getName());
    }

    private JsonNode search(String q) throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/products").param("q", q).param("limit", "50"))
                .andExpect(status().isOk()).andReturn();
        return data(r);
    }

    @Test
    void cardsCarryPriceDiscountImagesColorsAndStockFlags() throws Exception {
        JsonNode items = list("&sort=popular").get("items");
        JsonNode cottonCard = items.get(0);
        assertThat(cottonCard.get("slug").asText()).isEqualTo(cotton.getSlug());
        assertThat(cottonCard.get("price").decimalValue()).isEqualByComparingTo("800");
        assertThat(cottonCard.get("mrp").decimalValue()).isEqualByComparingTo("1000");
        assertThat(cottonCard.get("discountPct").decimalValue()).isEqualByComparingTo("20");
        assertThat(cottonCard.get("inStock").asBoolean()).isTrue();
        assertThat(cottonCard.get("categorySlug").asText()).isEqualTo(child.getSlug());
        assertThat(cottonCard.get("colors")).hasSize(1);
        assertThat(cottonCard.get("colors").get(0).get("name").asText()).isEqualTo("Red");
        assertThat(cottonCard.has("imageUrl")).as("no images -> field omitted").isFalse();

        JsonNode silkCard = items.get(1);
        assertThat(silkCard.get("imageUrl").asText()).as("primary image first").isEqualTo("/placeholders/product-1.svg");
        assertThat(silkCard.get("hoverImageUrl").asText()).isEqualTo("/placeholders/product-2.svg");
        assertThat(silkCard.get("colors")).hasSize(2);

        JsonNode sareeCard = items.get(2);
        assertThat(sareeCard.get("inStock").asBoolean()).isFalse();
        assertThat(sareeCard.get("festive").asBoolean()).isTrue();
    }

    @Test
    void productDetailHasTheFullShape() throws Exception {
        silk.setDescription("Soft silk kurti");
        silk.setFabric("Silk blend");
        silk.setCareInstructions("Dry clean only");
        productRepository.save(silk);

        MvcResult r = mvc.perform(get("/api/v1/products/" + silk.getSlug()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        String raw = r.getResponse().getContentAsString();
        assertThat(raw).contains("\"price\":1500.00").contains("\"mrp\":2000.00").contains("\"discountPct\":25.00");

        JsonNode d = data(r);
        assertThat(d.get("name").asText()).isEqualTo(silk.getName());
        assertThat(d.get("sku").asText()).isEqualTo(silk.getSkuBase());
        assertThat(d.get("fabric").asText()).isEqualTo("Silk blend");
        assertThat(d.get("careInstructions").asText()).isEqualTo("Dry clean only");
        assertThat(d.get("category").get("slug").asText()).isEqualTo(parent.getSlug());
        assertThat(d.get("inStock").asBoolean()).isTrue();

        JsonNode images = d.get("images");
        assertThat(images).hasSize(2);
        assertThat(images.get(0).get("primary").asBoolean()).isTrue();
        assertThat(images.get(0).get("url").asText()).isEqualTo("/placeholders/product-1.svg");

        JsonNode sizes = d.get("sizes");
        assertThat(sizes).hasSize(2);
        assertThat(sizes.get(0).get("label").asText()).isEqualTo("M");
        assertThat(sizes.get(0).get("inStock").asBoolean()).isTrue();
        assertThat(sizes.get(1).get("label").asText()).isEqualTo("L");
        assertThat(sizes.get(1).get("inStock").asBoolean()).isFalse();

        JsonNode colors = d.get("colors");
        assertThat(colors).hasSize(2);

        JsonNode variants = d.get("variants");
        assertThat(variants).hasSize(2);
        JsonNode mRed = variants.get(0);
        assertThat(mRed.get("sizeLabel").asText()).isEqualTo("M");
        assertThat(mRed.get("colorName").asText()).isEqualTo("Red");
        assertThat(mRed.get("inStock").asBoolean()).isTrue();
        assertThat(mRed.get("availableQty").asInt()).isEqualTo(5);
        assertThat(mRed.get("price").decimalValue()).isEqualByComparingTo("1500");
        JsonNode lBlue = variants.get(1);
        assertThat(lBlue.get("inStock").asBoolean()).isFalse();
        assertThat(lBlue.get("availableQty").asInt()).isZero();
    }

    @Test
    void variantPriceOverrideAndAvailableQtyCapShowOnTheDetail() throws Exception {
        var v = newVariant(silk, "XL", "Black", 500);
        v.setPriceOverride(new java.math.BigDecimal("1800"));
        variantRepository.save(v);
        JsonNode d = data(mvc.perform(get("/api/v1/products/" + silk.getSlug())).andExpect(status().isOk()).andReturn());
        JsonNode xl = null;
        for (JsonNode n : d.get("variants")) {
            if (n.get("sizeLabel").asText().equals("XL")) {
                xl = n;
            }
        }
        assertThat(xl).isNotNull();
        assertThat(xl.get("price").decimalValue()).isEqualByComparingTo("1800");
        assertThat(xl.get("discountPct").decimalValue()).isEqualByComparingTo("10");
        assertThat(xl.get("availableQty").asInt()).as("capped at checkout.maxQtyPerItem (10)").isEqualTo(10);
    }

    @Test
    void inactiveVariantsAreHiddenFromTheDetail() throws Exception {
        var v = variantRepository.findByProductIdOrderByIdAsc(silk.getId()).get(0);
        v.setActive(false);
        variantRepository.save(v);
        JsonNode d = data(mvc.perform(get("/api/v1/products/" + silk.getSlug())).andReturn());
        assertThat(d.get("variants")).hasSize(1);
    }

    @Test
    void unknownDraftOrArchivedProductsAre404() throws Exception {
        mvc.perform(get("/api/v1/products/no-such-" + tag))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_NOT_FOUND"));
        mvc.perform(get("/api/v1/products/" + draft.getSlug())).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/products/" + draft.getSlug() + "/related")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/products/" + draft.getSlug() + "/reviews")).andExpect(status().isNotFound());
    }

    @Test
    void relatedProductsComeFromTheSameCategoryFirst() throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/products/" + silk.getSlug() + "/related?limit=5"))
                .andExpect(status().isOk()).andReturn();
        JsonNode items = data(r);
        assertThat(items.get(0).get("slug").asText()).isEqualTo(saree.getSlug());
        for (JsonNode n : items) {
            assertThat(n.get("slug").asText()).isNotEqualTo(silk.getSlug());
            assertThat(n.get("slug").asText()).isNotEqualTo(draft.getSlug());
        }
        assertThat(items.size()).isLessThanOrEqualTo(5);
    }

    @Test
    void suggestMatchesNamesAndNeedsTwoCharacters() throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/products/suggest").param("q", tag + " Si"))
                .andExpect(status().isOk()).andReturn();
        JsonNode items = data(r);
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("name").asText()).isEqualTo(silk.getName());
        assertThat(items.get(0).get("slug").asText()).isEqualTo(silk.getSlug());
        assertThat(items.get(0).get("price").decimalValue()).isEqualByComparingTo("1500");

        mvc.perform(get("/api/v1/products/suggest").param("q", "a"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get("/api/v1/products/suggest")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void filterOptionsListSizesColorsAndPriceRange() throws Exception {
        JsonNode d = data(mvc.perform(get("/api/v1/products/filters")).andExpect(status().isOk()).andReturn());
        List<String> sizes = new ArrayList<>();
        d.get("sizes").forEach(n -> sizes.add(n.get("label").asText()));
        assertThat(sizes).contains("S", "M", "L", "FREE");
        List<String> colors = new ArrayList<>();
        d.get("colors").forEach(n -> colors.add(n.get("name").asText()));
        assertThat(colors).contains("Red", "Blue", "Gold");
        assertThat(d.get("minPrice").decimalValue()).isLessThanOrEqualTo(new java.math.BigDecimal("800"));
        assertThat(d.get("maxPrice").decimalValue()).isGreaterThanOrEqualTo(new java.math.BigDecimal("2500"));
    }

    @Test
    void categoryTreeIsNestedActiveOnlyAndCountsActiveProducts() throws Exception {
        Category inactive = newCategory("Hidden", parent, false);
        newProduct(inactive, tag + " Hidden Kurti", "500", "400", null);

        MvcResult r = mvc.perform(get("/api/v1/categories")).andExpect(status().isOk()).andReturn();
        JsonNode parentNode = null;
        for (JsonNode n : data(r)) {
            if (n.get("slug").asText().equals(parent.getSlug())) {
                parentNode = n;
            }
        }
        assertThat(parentNode).as("parent is a root of the tree").isNotNull();
        assertThat(parentNode.get("productCount").asLong()).as("2 own ACTIVE + 1 in child; draft excluded").isEqualTo(3);
        JsonNode children = parentNode.get("children");
        assertThat(children).hasSize(1);
        assertThat(children.get(0).get("slug").asText()).isEqualTo(child.getSlug());
        assertThat(children.get(0).get("productCount").asLong()).isEqualTo(1);
        assertThat(children.get(0).get("children")).isEmpty();
    }
}
