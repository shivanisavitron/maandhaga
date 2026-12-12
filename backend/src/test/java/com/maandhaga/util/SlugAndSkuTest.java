package com.maandhaga.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

class SlugAndSkuTest {

    @Test
    void slugifyHandlesSeedCategoryNames() {
        assertThat(SlugUtil.slugify("Kurtis")).isEqualTo("kurtis");
        assertThat(SlugUtil.slugify("Ethnic Suits")).isEqualTo("ethnic-suits");
        assertThat(SlugUtil.slugify("Co-ord Sets")).isEqualTo("co-ord-sets");
        assertThat(SlugUtil.slugify("Festive Collection")).isEqualTo("festive-collection");
        assertThat(SlugUtil.slugify("Everyday Ethnic Wear")).isEqualTo("everyday-ethnic-wear");
        assertThat(SlugUtil.slugify("Accessories & Jewellery")).isEqualTo("accessories-jewellery");
    }

    @Test
    void slugifyNormalizesAccentsPunctuationAndEdges() {
        assertThat(SlugUtil.slugify("  Crème   Brûlée!!  ")).isEqualTo("creme-brulee");
        assertThat(SlugUtil.slugify("Women's Kurta -- Set (2 pcs)")).isEqualTo("womens-kurta-set-2-pcs");
        assertThat(SlugUtil.slugify("---")).isEqualTo("item");
        assertThat(SlugUtil.slugify("")).isEqualTo("item");
        assertThat(SlugUtil.slugify(null)).isEqualTo("item");
        assertThat(SlugUtil.slugify("कुर्ता")).isEqualTo("item");
    }

    @Test
    void slugifyTruncatesLongInput() {
        String slug = SlugUtil.slugify("a".repeat(400));
        assertThat(slug).hasSize(SlugUtil.MAX_LENGTH);
    }

    @Test
    void uniqueSlugAppendsCounter() {
        Set<String> taken = new HashSet<>(Set.of("silk-kurti", "silk-kurti-2"));
        assertThat(SlugUtil.uniqueSlug("Silk Kurti", taken::contains)).isEqualTo("silk-kurti-3");
        assertThat(SlugUtil.uniqueSlug("Cotton Kurti", taken::contains)).isEqualTo("cotton-kurti");
    }

    @Test
    void productBaseHasPrefixCategoryCodeAndRandomPart() {
        String sku = SkuGenerator.productBase("Kurtis");
        assertThat(sku).matches("MD-KUR-[2-9A-HJ-NP-Z]{6}");
        assertThat(SkuGenerator.productBase("1234")).matches("MD-[2-9A-HJ-NP-Z]{6}");
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 200; i++) {
            seen.add(SkuGenerator.productBase("Kurtis"));
        }
        assertThat(seen).hasSizeGreaterThan(190);
    }

    @Test
    void variantSkuIsDeterministicAndNormalized() {
        assertThat(SkuGenerator.variantSku("md-kur-abc234", "XL", "Navy Blue")).isEqualTo("MD-KUR-ABC234-XL-NAVYBLUE");
        assertThat(SkuGenerator.variantSku("MD-KUR-ABC234", "Free", null)).isEqualTo("MD-KUR-ABC234-FREE");
        assertThat(SkuGenerator.variantSku("MD-KUR-ABC234", "M", "Dark Green"))
                .isNotEqualTo(SkuGenerator.variantSku("MD-KUR-ABC234", "M", "Dark Grey"));
    }
}
