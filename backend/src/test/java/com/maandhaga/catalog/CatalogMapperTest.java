package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductDetailDto;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.service.spec.ProductSpecifications;
import com.maandhaga.util.MoneyUtil;

/** Pure mapping rules: image order, stock flags, price per variant, quantity cap, display names, LIKE escaping. */
class CatalogMapperTest {

    private final CatalogMapper mapper = new CatalogMapper();

    private Product product() {
        Product p = new Product();
        p.setId(1L);
        p.setName("Kurti");
        p.setSlug("kurti");
        p.setSkuBase("MD-KUR-AAAAAA");
        p.setMrp(MoneyUtil.of(2000));
        p.setSalePrice(MoneyUtil.of(1500));
        p.setDiscountPct(MoneyUtil.of(25));
        p.setAvgRating(new BigDecimal("4.50"));
        p.setReviewCount(2);
        return p;
    }

    private Category category() {
        Category c = new Category();
        c.setId(9L);
        c.setName("Kurtis");
        c.setSlug("kurtis");
        return c;
    }

    private ProductVariant variant(long id, Product p, long sizeId, String size, int sizeOrder, long colorId, String color) {
        ProductSize s = new ProductSize();
        s.setId(sizeId);
        s.setLabel(size);
        s.setSortOrder(sizeOrder);
        ProductColor c = new ProductColor();
        c.setId(colorId);
        c.setName(color);
        c.setHexCode("#112233");
        ProductVariant v = new ProductVariant();
        v.setId(id);
        v.setProduct(p);
        v.setSize(s);
        v.setColor(c);
        v.setSku("SKU-" + id);
        return v;
    }

    private Inventory inv(ProductVariant v, int onHand, int reserved, Integer threshold) {
        Inventory i = new Inventory();
        i.setVariant(v);
        i.setOnHand(onHand);
        i.setReserved(reserved);
        i.setLowStockThreshold(threshold);
        return i;
    }

    private ProductImage image(long id, Product p, int order, boolean primary) {
        ProductImage i = new ProductImage();
        i.setId(id);
        i.setProduct(p);
        i.setUrl("/img/" + id);
        i.setSortOrder(order);
        i.setPrimary(primary);
        return i;
    }

    @Test
    void galleryOrdersPrimaryFirstThenSortOrderThenId() {
        Product p = product();
        List<ProductImage> ordered = CatalogMapper.orderImages(
                List.of(image(3, p, 2, false), image(1, p, 5, true), image(2, p, 2, false), image(4, p, 0, false)));
        assertThat(ordered).extracting(ProductImage::getId).containsExactly(1L, 4L, 2L, 3L);
    }

    @Test
    void cardUsesPrimaryAndSecondImageDistinctColoursAndStockFlag() {
        Product p = product();
        ProductVariant red = variant(1, p, 1, "M", 30, 1, "Red");
        ProductVariant red2 = variant(2, p, 2, "L", 40, 1, "Red");
        ProductVariant blue = variant(3, p, 1, "M", 30, 2, "Blue");
        blue.setActive(false);
        ProductCardDto card = mapper.toCard(p, "Kurtis", "kurtis",
                List.of(image(1, p, 1, false), image(2, p, 0, true)), List.of(red, red2, blue),
                Map.of(1L, 0, 2L, 3, 3L, 50));
        assertThat(card.imageUrl()).isEqualTo("/img/2");
        assertThat(card.hoverImageUrl()).isEqualTo("/img/1");
        assertThat(card.colors()).as("inactive blue is not offered").extracting("name").containsExactly("Red");
        assertThat(card.inStock()).isTrue();
        assertThat(card.price()).isEqualByComparingTo("1500");

        ProductCardDto sold = mapper.toCard(p, "Kurtis", "kurtis", List.of(), List.of(red), Map.of(1L, 0));
        assertThat(sold.inStock()).isFalse();
        assertThat(sold.imageUrl()).isNull();
        assertThat(sold.hoverImageUrl()).isNull();
    }

    @Test
    void detailGroupsSizesAndColoursAndCapsTheExposedQuantity() {
        Product p = product();
        ProductVariant mRed = variant(1, p, 1, "M", 30, 1, "Red");
        ProductVariant lRed = variant(2, p, 2, "L", 40, 1, "Red");
        ProductVariant lBlue = variant(3, p, 2, "L", 40, 2, "Blue");
        ProductVariant hidden = variant(4, p, 3, "XL", 50, 2, "Blue");
        hidden.setActive(false);
        lBlue.setPriceOverride(MoneyUtil.of(1800));
        Map<Long, Inventory> inventories = Map.of(
                1L, inv(mRed, 500, 0, null),    // plenty: capped at 10
                2L, inv(lRed, 3, 0, null),      // 3 <= default threshold 5 -> low stock
                3L, inv(lBlue, 6, 6, null),     // everything reserved -> out of stock
                4L, inv(hidden, 9, 0, null));

        ProductDetailDto d = mapper.toDetail(p, category(), List.of(), List.of(lBlue, hidden, lRed, mRed),
                inventories, 10, 5);

        assertThat(d.sku()).isEqualTo("MD-KUR-AAAAAA");
        assertThat(d.category().slug()).isEqualTo("kurtis");
        assertThat(d.inStock()).isTrue();
        assertThat(d.variants()).extracting(ProductDetailDto.Variant::id).containsExactly(1L, 3L, 2L)
                .as("ordered by size order, then colour name (Blue before Red)");
        ProductDetailDto.Variant first = d.variants().get(0);
        assertThat(first.availableQty()).isEqualTo(10);
        assertThat(first.lowStock()).isFalse();
        ProductDetailDto.Variant blue = d.variants().get(1);
        assertThat(blue.inStock()).isFalse();
        assertThat(blue.availableQty()).isZero();
        assertThat(blue.lowStock()).as("out of stock is not 'low stock'").isFalse();
        assertThat(blue.price()).isEqualByComparingTo("1800");
        assertThat(blue.discountPct()).isEqualByComparingTo("10");
        ProductDetailDto.Variant low = d.variants().get(2);
        assertThat(low.availableQty()).isEqualTo(3);
        assertThat(low.lowStock()).isTrue();

        assertThat(d.sizes()).extracting(ProductDetailDto.SizeOption::label).containsExactly("M", "L");
        assertThat(d.sizes().get(1).inStock()).as("L is in stock through the red variant").isTrue();
        assertThat(d.colors()).extracting(ProductDetailDto.ColorOption::name).containsExactly("Red", "Blue");
        assertThat(d.colors().get(1).inStock()).as("Blue only has the sold out L").isFalse();
    }

    @Test
    void perVariantThresholdOverridesTheGlobalOne() {
        Product p = product();
        ProductVariant v = variant(1, p, 1, "M", 30, 1, "Red");
        ProductDetailDto d = mapper.toDetail(p, category(), List.of(), List.of(v),
                Map.of(1L, inv(v, 8, 0, 10)), 10, 5);
        assertThat(d.variants().get(0).lowStock()).isTrue();
    }

    @Test
    void reviewerNamesAreAbbreviated() {
        assertThat(CatalogMapper.displayName("Priya Sharma")).isEqualTo("Priya S.");
        assertThat(CatalogMapper.displayName("  anita   kumari  rao ")).isEqualTo("anita R.");
        assertThat(CatalogMapper.displayName("Meera")).isEqualTo("Meera");
        assertThat(CatalogMapper.displayName("  ")).isEqualTo("Customer");
        assertThat(CatalogMapper.displayName(null)).isEqualTo("Customer");
    }

    @Test
    void likePatternsEscapeWildcardsAndLowerCase() {
        assertThat(ProductSpecifications.likePattern("Silk")).isEqualTo("%silk%");
        assertThat(ProductSpecifications.likePattern("100%")).isEqualTo("%100\\%%");
        assertThat(ProductSpecifications.likePattern("a_b")).isEqualTo("%a\\_b%");
        assertThat(ProductSpecifications.likePattern("a\\b")).isEqualTo("%a\\\\b%");
        assertThat(ProductSpecifications.likePattern(null)).isEqualTo("%%");
    }
}
