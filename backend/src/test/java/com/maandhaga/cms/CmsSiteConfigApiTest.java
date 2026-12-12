package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.SiteSetting;
import com.maandhaga.repository.SiteSettingRepository;

class CmsSiteConfigApiTest extends AbstractCmsApiTest {

    @Autowired SiteSettingRepository settingRepository;

    private JsonNode config() throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/site/config")).andExpect(status().isOk()).andReturn();
        return data(r);
    }

    @Test
    void publicConfigHasTheDocumentedShapeAndNeedsNoLogin() throws Exception {
        JsonNode c = config();
        assertThat(c.at("/brand/name").asText()).isNotBlank();
        assertThat(c.at("/brand/tagline").asText()).isNotBlank();
        assertThat(c.at("/brand/logoUrl").asText()).startsWith("/");
        assertThat(c.at("/brand/faviconUrl").asText()).startsWith("/");
        for (String token : List.of("white", "beige", "nude", "charcoal", "muted")) {
            assertThat(c.at("/theme/colors/" + token).asText()).matches("#[0-9A-F]{6}");
        }
        assertThat(c.at("/announcement/enabled").isBoolean()).isTrue();
        assertThat(c.at("/announcement/text").isTextual()).isTrue();
        assertThat(c.at("/contact/email").isTextual()).isTrue();
        assertThat(c.at("/social/instagram").isTextual()).isTrue();
        assertThat(c.at("/seo/defaultTitle").asText()).isNotBlank();
        assertThat(c.at("/newsletter/title").asText()).isNotBlank();
        // every menu is present (seed data fills HEADER, FOOTER_SHOP, FOOTER_HELP, FOOTER_COMPANY)
        for (String menu : List.of("HEADER", "FOOTER_SHOP", "FOOTER_HELP", "FOOTER_COMPANY", "SOCIAL")) {
            assertThat(c.at("/menus/" + menu).isArray()).as(menu).isTrue();
        }
        assertThat(c.at("/menus/HEADER").size()).isPositive();
        assertThat(c.at("/menus/HEADER/0/label").asText()).isNotBlank();
        assertThat(c.at("/menus/HEADER/0/url").asText()).startsWith("/");
        assertThat(c.at("/menus/HEADER/0/openInNewTab").isBoolean()).isTrue();
        // public business flags
        assertThat(c.at("/business/cod/enabled").isBoolean()).isTrue();
        assertThat(c.at("/business/cod/fee").decimalValue()).isNotNull();
        assertThat(c.at("/business/cod/maxOrderAmount").decimalValue().signum()).isPositive();
        assertThat(c.at("/business/shipping/freeThreshold").decimalValue()).isNotNull();
        assertThat(c.at("/business/shipping/flatRate").decimalValue()).isNotNull();
        assertThat(c.at("/business/payments/onlineEnabled").isBoolean()).isTrue();
        assertThat(c.at("/business/tax/pricesInclusive").isBoolean()).isTrue();
        assertThat(c.at("/business/tax/gstRatePercent").decimalValue()).isNotNull();
        assertThat(c.at("/business/returns/windowDays").isInt()).isTrue();
    }

    @Test
    void nonPublicSettingsNeverLeak() throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/site/config")).andExpect(status().isOk()).andReturn();
        String raw = r.getResponse().getContentAsString();
        assertThat(raw).doesNotContain("maxQtyPerItem").doesNotContain("lowStock").doesNotContain("customerAllowedUntil")
                .doesNotContain("cancellation").doesNotContain("checkout").doesNotContain("inventory");
    }

    @Test
    void inactiveMenuItemsAreHiddenAndOrderFollowsSortOrder() throws Exception {
        String tag = random();
        for (Object[] row : new Object[][] {{"Second " + tag, 920, true}, {"First " + tag, 910, true},
                {"Hidden " + tag, 930, false}}) {
            mvc.perform(superJson(post("/api/v1/admin/cms/menus"), map("menu", "FOOTER_HELP", "label", row[0],
                    "url", "/pages/x-" + tag, "sortOrder", row[1], "active", row[2]))).andExpect(status().isCreated());
        }
        JsonNode items = config().at("/menus/FOOTER_HELP");
        List<String> labels = new java.util.ArrayList<>();
        items.forEach(i -> labels.add(i.get("label").asText()));
        assertThat(labels).contains("First " + tag, "Second " + tag).doesNotContain("Hidden " + tag);
        assertThat(labels.indexOf("First " + tag)).isLessThan(labels.indexOf("Second " + tag));
    }

    @Test
    void configIsCachedUntilAWriteGoesThroughTheApi() throws Exception {
        String before = "Before " + random();
        String after = "After " + random();
        mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", map("announcement.text", before))))
                .andExpect(status().isOk());
        assertThat(config().at("/announcement/text").asText()).isEqualTo(before);

        // change the row behind the services' back: both caches still serve the old value
        SiteSetting row = settingRepository.findBySettingKey("announcement.text").orElseThrow();
        row.setSettingValue("Sneaky " + random());
        settingRepository.saveAndFlush(row);
        assertThat(config().at("/announcement/text").asText()).isEqualTo(before);

        // a write through the API evicts and the next read shows the new value
        mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", map("announcement.text", after))))
                .andExpect(status().isOk());
        assertThat(config().at("/announcement/text").asText()).isEqualTo(after);
    }

    @Test
    void themeWriteEvictsTheConfigToo() throws Exception {
        assertThat(config().at("/theme/colors/nude").asText()).isNotBlank();
        mvc.perform(superJson(put("/api/v1/admin/cms/theme"), map("white", "#FFFFFF", "beige", "#F5F0E8",
                "nude", "#AABBCC", "charcoal", "#252525", "muted", "#777777"))).andExpect(status().isOk());
        assertThat(config().at("/theme/colors/nude").asText()).isEqualTo("#AABBCC");
    }
}
