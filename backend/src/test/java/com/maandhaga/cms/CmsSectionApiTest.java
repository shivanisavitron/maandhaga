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

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

class CmsSectionApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/sections";

    private JsonNode list() throws Exception {
        return data(mvc.perform(asSuper(get(BASE))).andExpect(status().isOk()).andReturn());
    }

    private JsonNode byKey(String key) throws Exception {
        for (JsonNode s : list()) {
            if (key.equals(s.get("sectionKey").asText())) {
                return s;
            }
        }
        throw new AssertionError("section not found: " + key);
    }

    @Test
    void sevenSeededSectionsAreListedInOrder() throws Exception {
        JsonNode sections = list();
        assertThat(sections.size()).isGreaterThanOrEqualTo(7);
        int last = Integer.MIN_VALUE;
        for (JsonNode s : sections) {
            assertThat(s.get("sortOrder").asInt()).isGreaterThanOrEqualTo(last);
            last = s.get("sortOrder").asInt();
            assertThat(s.get("config").isObject()).isTrue();
        }
        assertThat(byKey("new_arrivals").get("title").asText()).isNotBlank();
    }

    @Test
    void editChangesTitleVisibilityAndConfigButNotTheKey() throws Exception {
        JsonNode s = byKey("best_sellers");
        long id = s.get("id").asLong();
        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), map("title", "Top Picks",
                "subtitle", "Most loved", "visible", false, "sortOrder", 35, "config", map("limit", 12))))
                .andExpect(status().isOk()).andReturn());
        assertThat(updated.get("sectionKey").asText()).isEqualTo("best_sellers");
        assertThat(updated.get("title").asText()).isEqualTo("Top Picks");
        assertThat(updated.get("visible").asBoolean()).isFalse();
        assertThat(updated.get("sortOrder").asInt()).isEqualTo(35);
        assertThat(updated.at("/config/limit").asInt()).isEqualTo(12);

        // hidden sections vanish from the public home page
        JsonNode home = data(mvc.perform(get("/api/v1/home")).andReturn());
        for (JsonNode sec : home.get("sections")) {
            assertThat(sec.get("key").asText()).isNotEqualTo("best_sellers");
        }

        // omitted visible/sortOrder/config keep their values
        JsonNode kept = data(mvc.perform(superJson(put(BASE + "/" + id), map("title", "Top Picks 2")))
                .andExpect(status().isOk()).andReturn());
        assertThat(kept.get("visible").asBoolean()).isFalse();
        assertThat(kept.at("/config/limit").asInt()).isEqualTo(12);
    }

    @Test
    void configMustBeAnObjectWithASaneLimit() throws Exception {
        long id = byKey("categories").get("id").asLong();
        JsonNode notObject = body(mvc.perform(superJson(put(BASE + "/" + id), map("title", "x", "config",
                List.of(1, 2)))).andExpect(status().isBadRequest()).andReturn());
        assertThat(notObject.at("/error/fieldErrors/0/field").asText()).isEqualTo("config");
        mvc.perform(superJson(put(BASE + "/" + id), map("title", "x", "config", "text")))
                .andExpect(status().isBadRequest());
        JsonNode badLimit = body(mvc.perform(superJson(put(BASE + "/" + id), map("title", "x", "config",
                map("limit", 500)))).andExpect(status().isBadRequest()).andReturn());
        assertThat(badLimit.at("/error/fieldErrors/0/field").asText()).isEqualTo("config.limit");
    }

    @Test
    void sectionsCannotBeCreatedOrDeleted() throws Exception {
        mvc.perform(superJson(post(BASE), map("sectionKey", "extra", "title", "Extra")))
                .andExpect(status().isMethodNotAllowed());
        long id = byKey("festive").get("id").asLong();
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void unknownSectionIs404() throws Exception {
        mvc.perform(superJson(put(BASE + "/999999999"), map("title", "x"))).andExpect(status().isNotFound());
    }

    @Test
    void reorderPersistsAndRequiresEverySection() throws Exception {
        List<Long> ids = new ArrayList<>();
        list().forEach(s -> ids.add(s.get("id").asLong()));
        List<Long> reversed = new ArrayList<>(ids);
        Collections.reverse(reversed);
        JsonNode result = data(mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed)))
                .andExpect(status().isOk()).andReturn());
        List<Long> after = new ArrayList<>();
        result.forEach(s -> after.add(s.get("id").asLong()));
        assertThat(after).isEqualTo(reversed);

        mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed.subList(1, reversed.size()))))
                .andExpect(status().isBadRequest());
        mvc.perform(superJson(put(BASE + "/reorder"), map("ids", List.of()))).andExpect(status().isBadRequest());
    }
}
