package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

class CmsTestimonialApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/testimonials";

    private Map<String, Object> body(String name) {
        return map("customerName", name, "location", "Pune", "quote", "Lovely fabric and fit.", "rating", 5,
                "avatarUrl", "/placeholders/avatar-1.svg");
    }

    private JsonNode create(String name) throws Exception {
        return data(mvc.perform(superJson(post(BASE), body(name))).andExpect(status().isCreated()).andReturn());
    }

    @Test
    void createReadUpdateDelete() throws Exception {
        String tag = random();
        JsonNode created = create("Asha " + tag);
        long id = created.get("id").asLong();
        assertThat(created.get("rating").asInt()).isEqualTo(5);
        assertThat(created.get("active").asBoolean()).isTrue();

        Map<String, Object> change = body("Asha Updated " + tag);
        change.put("rating", 4);
        change.put("active", false);
        change.put("avatarUrl", null);
        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), change)).andExpect(status().isOk())
                .andReturn());
        assertThat(updated.get("customerName").asText()).isEqualTo("Asha Updated " + tag);
        assertThat(updated.get("rating").asInt()).isEqualTo(4);
        assertThat(updated.get("active").asBoolean()).isFalse();
        assertThat(updated.has("avatarUrl")).isFalse();

        assertThat(data(mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isOk()).andReturn())
                .get("quote").asText()).isNotBlank();
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void validationRejectsBadRatingBlankQuoteAndBadAvatarUrl() throws Exception {
        Map<String, Object> bad = body("Bad " + random());
        bad.put("rating", 6);
        bad.put("quote", "  ");
        bad.put("avatarUrl", "data:image/png;base64,AAAA");
        JsonNode err = super.body(mvc.perform(superJson(post(BASE), bad)).andExpect(status().isBadRequest())
                .andReturn());
        String fields = err.at("/error/fieldErrors").toString();
        assertThat(fields).contains("rating").contains("quote").contains("avatarUrl");
        Map<String, Object> zero = body("Zero " + random());
        zero.put("rating", 0);
        mvc.perform(superJson(post(BASE), zero)).andExpect(status().isBadRequest());
    }

    @Test
    void inactiveTestimonialsAreHiddenFromTheHomePage() throws Exception {
        String hidden = "Hidden " + random();
        String shown = "Shown " + random();
        Map<String, Object> h = body(hidden);
        h.put("active", false);
        mvc.perform(superJson(post(BASE), h)).andExpect(status().isCreated());
        mvc.perform(superJson(post(BASE), body(shown))).andExpect(status().isCreated());
        // the testimonials section shows `limit` entries: make room by lifting the limit
        JsonNode sections = data(mvc.perform(asSuper(get("/api/v1/admin/cms/sections"))).andReturn());
        for (JsonNode s : sections) {
            if ("testimonials".equals(s.get("sectionKey").asText())) {
                mvc.perform(superJson(put("/api/v1/admin/cms/sections/" + s.get("id").asLong()),
                        map("title", "T", "config", map("limit", 24)))).andExpect(status().isOk());
            }
        }
        String home = mvc.perform(get("/api/v1/home")).andReturn().getResponse().getContentAsString();
        assertThat(home).contains(shown).doesNotContain(hidden);
    }

    @Test
    void reorderPersistsTheOrderAndRequiresEveryId() throws Exception {
        create("R1 " + random());
        create("R2 " + random());
        create("R3 " + random());
        List<Long> ids = new ArrayList<>();
        data(mvc.perform(asSuper(get(BASE))).andReturn()).forEach(n -> ids.add(n.get("id").asLong()));
        List<Long> reversed = new ArrayList<>(ids);
        Collections.reverse(reversed);
        JsonNode result = data(mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed)))
                .andExpect(status().isOk()).andReturn());
        List<Long> after = new ArrayList<>();
        result.forEach(n -> after.add(n.get("id").asLong()));
        assertThat(after).isEqualTo(reversed);
        mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed.subList(0, reversed.size() - 1))))
                .andExpect(status().isBadRequest());
    }
}
