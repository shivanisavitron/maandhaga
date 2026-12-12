package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.cms.SettingDefinitions;

class CmsSettingsApiTest extends AbstractCmsApiTest {

    private JsonNode setting(JsonNode view, String key) {
        for (JsonNode g : view.get("groups")) {
            for (JsonNode s : g.get("settings")) {
                if (s.get("key").asText().equals(key)) {
                    return s;
                }
            }
        }
        return null;
    }

    private JsonNode putExpect(Object values, int expectedStatus) throws Exception {
        MvcResult r = mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", values)))
                .andExpect(status().is(expectedStatus)).andReturn();
        return body(r);
    }

    private String fieldErrorFor(JsonNode body, String field) {
        for (JsonNode fe : body.at("/error/fieldErrors")) {
            if (fe.get("field").asText().equals(field)) {
                return fe.get("message").asText();
            }
        }
        return null;
    }

    @Test
    void definitionsCoverExactlyTheKnownKeys() {
        assertThat(SettingDefinitions.all().keySet()).isEqualTo(SiteSettingKeys.DEFAULTS.keySet());
        Set<String> groups = new HashSet<>();
        SiteSettingKeys.DEFAULTS.keySet().forEach(k -> groups.add(SiteSettingKeys.groupOf(k)));
        assertThat(SettingDefinitions.groupLabels().keySet()).containsAll(groups);
    }

    @Test
    void settingsAreReadGroupedWithTypeMetadata() throws Exception {
        MvcResult r = mvc.perform(asSuper(get("/api/v1/admin/settings"))).andExpect(status().isOk()).andReturn();
        JsonNode view = data(r);
        assertThat(view.get("groups").size()).isEqualTo(SettingDefinitions.groupLabels().size());
        assertThat(view.at("/groups/0/group").asText()).isEqualTo("shipping");
        JsonNode fee = setting(view, "cod.fee");
        assertThat(fee.get("type").asText()).isEqualTo("NUMBER");
        assertThat(fee.get("value").isNumber()).isTrue();
        assertThat(fee.get("defaultValue").decimalValue()).isEqualByComparingTo("49");
        assertThat(fee.get("min").decimalValue()).isEqualByComparingTo("0");
        assertThat(fee.get("publicValue").asBoolean()).isTrue();
        assertThat(setting(view, "cod.enabled").get("value").isBoolean()).isTrue();
        assertThat(setting(view, "theme.colors").get("value").isObject()).isTrue();
        assertThat(setting(view, "cancellation.customerAllowedUntil").get("options").size()).isEqualTo(4);
        assertThat(setting(view, "checkout.maxQtyPerItem").get("publicValue").asBoolean()).isFalse();
    }

    @Test
    void batchUpdateAcceptsNativeJsonTypesAndStoresCanonicalValues() throws Exception {
        JsonNode view = data(mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", map(
                "shipping.freeThreshold", 2499,
                "shipping.flatRate", "120.50",
                "cod.enabled", false,
                "cod.fee", 59,
                "returns.windowDays", 10,
                "tax.gstRatePercent", 12,
                "checkout.maxQtyPerItem", 6,
                "brand.name", "  MAANDHAGA Test  ",
                "announcement.link", "/shop?sort=newest",
                "social.instagram", "https://instagram.com/maandhaga",
                "social.facebook", "",
                "cancellation.customerAllowedUntil", "CONFIRMED"))))
                .andExpect(status().isOk()).andReturn());
        assertThat(setting(view, "shipping.freeThreshold").get("value").decimalValue()).isEqualByComparingTo("2499");
        assertThat(setting(view, "shipping.flatRate").get("value").decimalValue()).isEqualByComparingTo("120.5");
        assertThat(setting(view, "cod.enabled").get("value").asBoolean()).isFalse();
        assertThat(setting(view, "returns.windowDays").get("value").asInt()).isEqualTo(10);
        assertThat(setting(view, "brand.name").get("value").asText()).isEqualTo("MAANDHAGA Test");
        assertThat(setting(view, "cancellation.customerAllowedUntil").get("value").asText()).isEqualTo("CONFIRMED");

        JsonNode pub = data(mvc.perform(get("/api/v1/site/config")).andExpect(status().isOk()).andReturn());
        assertThat(pub.at("/business/cod/enabled").asBoolean()).isFalse();
        assertThat(pub.at("/business/shipping/freeThreshold").decimalValue()).isEqualByComparingTo("2499");
        assertThat(pub.at("/business/returns/windowDays").asInt()).isEqualTo(10);
        assertThat(pub.at("/brand/name").asText()).isEqualTo("MAANDHAGA Test");
    }

    @Test
    void themeColoursCanBeSetThroughTheSettingsEndpointToo() throws Exception {
        JsonNode view = data(mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", map("theme.colors",
                map("white", "#ffffff", "beige", "#f5f0e8", "nude", "#d8c3b0", "charcoal", "#252525",
                        "muted", "#777777")))))
                .andExpect(status().isOk()).andReturn());
        assertThat(setting(view, "theme.colors").at("/value/beige").asText()).isEqualTo("#F5F0E8");
    }

    @Test
    void unknownKeysAreRejectedWithAFieldError() throws Exception {
        JsonNode body = putExpect(map("not.a.setting", "x", "cod.fee", 10), 400);
        assertThat(body.at("/error/code").asText()).isEqualTo("VALIDATION_FAILED");
        assertThat(fieldErrorFor(body, "not.a.setting")).isEqualTo("Unknown setting");
        assertThat(fieldErrorFor(body, "cod.fee")).isNull();
    }

    @Test
    void invalidValuesGetPerKeyMessagesAndNothingIsSaved() throws Exception {
        JsonNode before = data(mvc.perform(asSuper(get("/api/v1/admin/settings"))).andReturn());
        JsonNode body = putExpect(map(
                "cod.fee", -1,
                "tax.gstRatePercent", 150,
                "checkout.maxQtyPerItem", 100,
                "returns.windowDays", 3.5,
                "cod.maxOrderAmount", 0,
                "shipping.flatRate", "abc",
                "shipping.freeThreshold", 10.123,
                "cod.enabled", "maybe",
                "brand.name", "   ",
                "brand.logoUrl", "javascript:alert(1)",
                "brand.faviconUrl", "http://insecure.example/x.png",
                "announcement.link", "//evil.example",
                "contact.email", "not-an-email",
                "social.instagram", "http://instagram.com/x",
                "cancellation.customerAllowedUntil", "SHIPPED",
                "theme.colors", map("white", "red"),
                "inventory.lowStockThreshold", -3,
                "seo.defaultTitle", "x".repeat(121)), 400);
        for (String key : new String[] {"cod.fee", "tax.gstRatePercent", "checkout.maxQtyPerItem",
                "returns.windowDays", "cod.maxOrderAmount", "shipping.flatRate", "shipping.freeThreshold",
                "cod.enabled", "brand.name", "brand.logoUrl", "brand.faviconUrl", "announcement.link",
                "contact.email", "social.instagram", "cancellation.customerAllowedUntil", "theme.colors",
                "inventory.lowStockThreshold", "seo.defaultTitle"}) {
            assertThat(fieldErrorFor(body, key)).as(key).isNotNull();
        }
        JsonNode after = data(mvc.perform(asSuper(get("/api/v1/admin/settings"))).andReturn());
        assertThat(after).isEqualTo(before);
    }

    @Test
    void boundariesAreAccepted() throws Exception {
        putExpect(map("checkout.maxQtyPerItem", 99, "tax.gstRatePercent", 0, "returns.windowDays", 0,
                "cod.fee", 0, "cod.maxOrderAmount", 1, "inventory.lowStockThreshold", 0,
                "announcement.link", "", "announcement.text", ""), 200);
    }

    @Test
    void emptyBodyIsRejected() throws Exception {
        putExpect(map(), 400);
    }
}
