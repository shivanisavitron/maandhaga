package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

class CmsBannerApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/banners";

    private Map<String, Object> banner(String placement, String title) {
        return map("placement", placement, "title", title, "subtitle", "Sub", "cta1Label", "Shop Now",
                "cta1Url", "/shop", "cta2Label", "Explore Collection", "cta2Url", "https://example.com/x",
                "imageUrl", "/placeholders/hero-1.svg", "mobileImageUrl", "/placeholders/hero-mobile.svg",
                "textPosition", "CENTER");
    }

    private JsonNode create(Map<String, Object> body) throws Exception {
        return data(mvc.perform(superJson(post(BASE), body)).andExpect(status().isCreated()).andReturn());
    }

    @Test
    void createReadUpdateDelete() throws Exception {
        String tag = random();
        JsonNode created = create(banner("PROMO", "Promo " + tag));
        long id = created.get("id").asLong();
        assertThat(created.get("placement").asText()).isEqualTo("PROMO");
        assertThat(created.get("textPosition").asText()).isEqualTo("CENTER");
        assertThat(created.get("active").asBoolean()).isTrue();
        assertThat(created.get("live").asBoolean()).isTrue();
        assertThat(created.get("sortOrder").asInt()).isPositive();
        assertThat(created.get("mobileImageUrl").asText()).isEqualTo("/placeholders/hero-mobile.svg");

        assertThat(data(mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isOk()).andReturn())
                .get("title").asText()).isEqualTo("Promo " + tag);

        Map<String, Object> changed = banner("PROMO", "Changed " + tag);
        changed.put("active", false);
        changed.put("mobileImageUrl", null);
        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), changed)).andExpect(status().isOk())
                .andReturn());
        assertThat(updated.get("title").asText()).isEqualTo("Changed " + tag);
        assertThat(updated.get("active").asBoolean()).isFalse();
        assertThat(updated.get("live").asBoolean()).isFalse();
        assertThat(updated.has("mobileImageUrl")).isFalse();

        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isNotFound());
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void newBannersAppendAtTheEndOfTheirPlacementAndListCanFilter() throws Exception {
        long a = create(banner("PROMO", "A " + random())).get("sortOrder").asLong();
        long b = create(banner("PROMO", "B " + random())).get("sortOrder").asLong();
        assertThat(b).isGreaterThan(a);
        JsonNode promo = data(mvc.perform(asSuper(get(BASE + "?placement=PROMO"))).andReturn());
        promo.forEach(n -> assertThat(n.get("placement").asText()).isEqualTo("PROMO"));
        assertThat(promo.size()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void scheduleDecidesWhetherABannerIsLiveAndEndMustFollowStart() throws Exception {
        Instant now = Instant.now();
        Map<String, Object> future = banner("PROMO", "Future " + random());
        future.put("startsAt", now.plus(2, ChronoUnit.DAYS).toString());
        future.put("endsAt", now.plus(5, ChronoUnit.DAYS).toString());
        assertThat(create(future).get("live").asBoolean()).isFalse();

        Map<String, Object> current = banner("PROMO", "Current " + random());
        current.put("startsAt", now.minus(1, ChronoUnit.DAYS).toString());
        current.put("endsAt", now.plus(1, ChronoUnit.DAYS).toString());
        assertThat(create(current).get("live").asBoolean()).isTrue();

        Map<String, Object> expired = banner("PROMO", "Expired " + random());
        expired.put("endsAt", now.minus(1, ChronoUnit.HOURS).toString());
        assertThat(create(expired).get("live").asBoolean()).isFalse();

        Map<String, Object> bad = banner("PROMO", "Bad " + random());
        bad.put("startsAt", now.plus(3, ChronoUnit.DAYS).toString());
        bad.put("endsAt", now.plus(1, ChronoUnit.DAYS).toString());
        JsonNode err = body(mvc.perform(superJson(post(BASE), bad)).andExpect(status().isBadRequest()).andReturn());
        assertThat(err.at("/error/code").asText()).isEqualTo("VALIDATION_FAILED");
        assertThat(err.at("/error/fieldErrors/0/field").asText()).isEqualTo("endsAt");
    }

    @Test
    void imageAndLinkUrlsAreValidated() throws Exception {
        Map<String, Object> bad = banner("HERO", "Bad " + random());
        bad.put("imageUrl", "javascript:alert(1)");
        bad.put("mobileImageUrl", "http://insecure.example/x.png");
        bad.put("cta1Url", "javascript:alert(1)");
        bad.put("cta2Url", "//evil.example");
        JsonNode err = body(mvc.perform(superJson(post(BASE), bad)).andExpect(status().isBadRequest()).andReturn());
        String fields = err.at("/error/fieldErrors").toString();
        assertThat(fields).contains("imageUrl").contains("mobileImageUrl").contains("cta1Url").contains("cta2Url");

        Map<String, Object> ok = banner("HERO", "Ok " + random());
        ok.put("imageUrl", "https://res.cloudinary.com/demo/image/upload/sample.jpg");
        ok.put("mobileImageUrl", "/media/banners/abc.webp");
        create(ok);

        Map<String, Object> missing = banner("HERO", "Missing " + random());
        missing.remove("imageUrl");
        mvc.perform(superJson(post(BASE), missing)).andExpect(status().isBadRequest());
        Map<String, Object> noPlacement = banner("HERO", "NoPlacement " + random());
        noPlacement.remove("placement");
        mvc.perform(superJson(post(BASE), noPlacement)).andExpect(status().isBadRequest());
    }

    @Test
    void reorderRequiresExactlyThePlacementsBannersAndPersistsTheOrder() throws Exception {
        // FESTIVE may already hold seeded banners: read the full set and reverse it
        create(banner("FESTIVE", "F1 " + random()));
        create(banner("FESTIVE", "F2 " + random()));
        create(banner("FESTIVE", "F3 " + random()));
        JsonNode current = data(mvc.perform(asSuper(get(BASE + "?placement=FESTIVE"))).andReturn());
        List<Long> ids = new ArrayList<>();
        current.forEach(n -> ids.add(n.get("id").asLong()));
        List<Long> reversed = new ArrayList<>(ids);
        java.util.Collections.reverse(reversed);

        JsonNode result = data(mvc.perform(superJson(put(BASE + "/reorder"),
                map("placement", "FESTIVE", "ids", reversed))).andExpect(status().isOk()).andReturn());
        List<Long> after = new ArrayList<>();
        result.forEach(n -> after.add(n.get("id").asLong()));
        assertThat(after).isEqualTo(reversed);
        JsonNode reread = data(mvc.perform(asSuper(get(BASE + "?placement=FESTIVE"))).andReturn());
        List<Long> persisted = new ArrayList<>();
        reread.forEach(n -> persisted.add(n.get("id").asLong()));
        assertThat(persisted).isEqualTo(reversed);

        // missing id, extra/foreign id and duplicates are rejected
        List<Long> missing = new ArrayList<>(reversed);
        missing.remove(0);
        mvc.perform(superJson(put(BASE + "/reorder"), map("placement", "FESTIVE", "ids", missing)))
                .andExpect(status().isBadRequest());
        List<Long> dup = new ArrayList<>(reversed);
        dup.set(0, dup.get(1));
        mvc.perform(superJson(put(BASE + "/reorder"), map("placement", "FESTIVE", "ids", dup)))
                .andExpect(status().isBadRequest());
        JsonNode hero = data(mvc.perform(asSuper(get(BASE + "?placement=HERO"))).andReturn());
        if (hero.size() > 0) {
            List<Long> foreign = new ArrayList<>(reversed);
            foreign.add(hero.get(0).get("id").asLong());
            mvc.perform(superJson(put(BASE + "/reorder"), map("placement", "FESTIVE", "ids", foreign)))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void liveBannersAppearOnThePublicHomeEndpoint() throws Exception {
        String title = "HomeVisible " + random();
        create(banner("PROMO", title));
        JsonNode home = data(mvc.perform(get("/api/v1/home")).andExpect(status().isOk()).andReturn());
        boolean found = false;
        for (JsonNode b : home.get("promoBanners")) {
            found |= title.equals(b.get("title").asText());
        }
        assertThat(found).isTrue();
    }
}
