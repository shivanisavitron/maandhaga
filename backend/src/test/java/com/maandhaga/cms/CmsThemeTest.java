package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.service.cms.ThemePalette;

class CmsThemeTest extends AbstractCmsApiTest {

    @Test
    void contrastMathMatchesWcagReferenceValues() {
        assertThat(ThemePalette.ratio("#000000", "#FFFFFF")).isEqualByComparingTo("21.00");
        assertThat(ThemePalette.ratio("#FFFFFF", "#FFFFFF")).isEqualByComparingTo("1.00");
        // order does not matter
        assertThat(ThemePalette.ratio("#FFFFFF", "#000000")).isEqualByComparingTo("21.00");
        // #777777 on white is the well-known 4.48:1 (just below AA)
        assertThat(ThemePalette.ratio("#777777", "#FFFFFF")).isEqualByComparingTo("4.48");
    }

    @Test
    void defaultPaletteReadsAsAccessible() throws Exception {
        MvcResult r = mvc.perform(asSuper(get("/api/v1/admin/cms/theme"))).andExpect(status().isOk()).andReturn();
        JsonNode d = data(r);
        assertThat(d.at("/colors/charcoal").asText()).isEqualTo("#252525");
        BigDecimal onWhite = d.at("/contrast/charcoalOnWhite").decimalValue();
        BigDecimal onBeige = d.at("/contrast/charcoalOnBeige").decimalValue();
        assertThat(onWhite).isBetween(new BigDecimal("15.0"), new BigDecimal("15.6"));
        assertThat(onBeige).isBetween(new BigDecimal("13.0"), new BigDecimal("14.0"));
        assertThat(onWhite.scale()).isLessThanOrEqualTo(2);
        assertThat(d.at("/contrast/minimumRecommended").decimalValue()).isEqualByComparingTo("4.5");
        assertThat(d.at("/contrast/passesAA").asBoolean()).isTrue();
        assertThat(d.at("/contrast/mutedOnWhite").decimalValue()).isEqualByComparingTo("4.48");
    }

    @Test
    void updateStoresUpperCaseTokensAndWarnsAboutLowContrast() throws Exception {
        MvcResult r = mvc.perform(superJson(put("/api/v1/admin/cms/theme"), map("white", "#ffffff", "beige",
                "#f5f0e8", "nude", "#d8c3b0", "charcoal", "#cccccc", "muted", "#777777")))
                .andExpect(status().isOk()).andReturn();
        JsonNode d = data(r);
        assertThat(d.at("/colors/charcoal").asText()).isEqualTo("#CCCCCC");
        assertThat(d.at("/contrast/charcoalOnWhite").decimalValue()).isLessThan(new BigDecimal("2"));
        assertThat(d.at("/contrast/passesAA").asBoolean()).isFalse();
        // and it is what a later GET returns
        assertThat(data(mvc.perform(asSuper(get("/api/v1/admin/cms/theme"))).andReturn()).at("/colors/charcoal")
                .asText()).isEqualTo("#CCCCCC");
    }

    @Test
    void invalidHexAndMissingTokensAreRejectedWithFieldErrors() throws Exception {
        MvcResult r = mvc.perform(superJson(put("/api/v1/admin/cms/theme"), map("white", "white", "beige", "#F5F0E",
                "nude", "#D8C3B0", "charcoal", "#GGGGGG", "muted", "#777777")))
                .andExpect(status().isBadRequest()).andReturn();
        JsonNode body = body(r);
        assertThat(body.at("/error/code").asText()).isEqualTo("VALIDATION_FAILED");
        String fields = body.at("/error/fieldErrors").toString();
        assertThat(fields).contains("\"white\"").contains("\"beige\"").contains("\"charcoal\"")
                .doesNotContain("\"nude\"").doesNotContain("\"muted\"");

        MvcResult missing = mvc.perform(superJson(put("/api/v1/admin/cms/theme"), map("white", "#FFFFFF")))
                .andExpect(status().isBadRequest()).andReturn();
        assertThat(body(missing).at("/error/fieldErrors").toString()).contains("\"beige\"").contains("\"muted\"");
    }
}
