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

class CmsMenuApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/menus";

    private Map<String, Object> item(String menu, String label, String url) {
        return map("menu", menu, "label", label, "url", url);
    }

    private JsonNode create(Map<String, Object> body) throws Exception {
        return data(mvc.perform(superJson(post(BASE), body)).andExpect(status().isCreated()).andReturn());
    }

    @Test
    void createReadUpdateDelete() throws Exception {
        String tag = random();
        JsonNode created = create(item("FOOTER_COMPANY", "Careers " + tag, "/pages/careers"));
        long id = created.get("id").asLong();
        assertThat(created.get("menu").asText()).isEqualTo("FOOTER_COMPANY");
        assertThat(created.get("active").asBoolean()).isTrue();
        assertThat(created.get("openInNewTab").asBoolean()).isFalse();

        Map<String, Object> change = item("FOOTER_COMPANY", "Jobs " + tag, "https://example.com/jobs");
        change.put("active", false);
        change.put("openInNewTab", true);
        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), change)).andExpect(status().isOk())
                .andReturn());
        assertThat(updated.get("label").asText()).isEqualTo("Jobs " + tag);
        assertThat(updated.get("url").asText()).isEqualTo("https://example.com/jobs");
        assertThat(updated.get("active").asBoolean()).isFalse();
        assertThat(updated.get("openInNewTab").asBoolean()).isTrue();

        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void itemsAppendToTheEndOfTheirOwnMenuAndListFilters() throws Exception {
        long first = create(item("SOCIAL", "Insta " + random(), "https://instagram.com/x")).get("sortOrder").asLong();
        long second = create(item("SOCIAL", "Face " + random(), "https://facebook.com/x")).get("sortOrder").asLong();
        assertThat(second).isGreaterThan(first);
        JsonNode social = data(mvc.perform(asSuper(get(BASE + "?menu=SOCIAL"))).andReturn());
        social.forEach(n -> assertThat(n.get("menu").asText()).isEqualTo("SOCIAL"));
        assertThat(social.size()).isGreaterThanOrEqualTo(2);
        assertThat(data(mvc.perform(asSuper(get(BASE))).andReturn()).size()).isGreaterThan(social.size());
    }

    @Test
    void movingAnItemToAnotherMenuAppendsItThere() throws Exception {
        JsonNode a = create(item("FOOTER_SHOP", "Mover " + random(), "/shop"));
        Map<String, Object> change = item("FOOTER_HELP", a.get("label").asText(), "/shop");
        JsonNode moved = data(mvc.perform(superJson(put(BASE + "/" + a.get("id").asLong()), change))
                .andExpect(status().isOk()).andReturn());
        assertThat(moved.get("menu").asText()).isEqualTo("FOOTER_HELP");
        JsonNode help = data(mvc.perform(asSuper(get(BASE + "?menu=FOOTER_HELP"))).andReturn());
        assertThat(help.get(help.size() - 1).get("id").asLong()).isEqualTo(a.get("id").asLong());
    }

    @Test
    void urlsAreValidated() throws Exception {
        for (String bad : new String[] {"javascript:alert(1)", "//evil.example", "http://insecure.example",
                "data:text/html,x", "shop", "/../etc/passwd", "ftp://x.example"}) {
            JsonNode err = body(mvc.perform(superJson(post(BASE), item("HEADER", "Bad", bad)))
                    .andExpect(status().isBadRequest()).andReturn());
            assertThat(err.at("/error/fieldErrors/0/field").asText()).as(bad).isEqualTo("url");
        }
        for (String good : new String[] {"/shop?category=kurtis", "https://example.com/a", "mailto:care@example.com",
                "tel:+910000000000"}) {
            create(item("FOOTER_HELP", "Good " + random(), good));
        }
        mvc.perform(superJson(post(BASE), item("NOPE", "x", "/shop"))).andExpect(status().isBadRequest());
        mvc.perform(superJson(post(BASE), map("menu", "HEADER", "label", " ", "url", "/shop")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void reorderIsPerMenuAndRejectsForeignOrIncompleteLists() throws Exception {
        create(item("FOOTER_SHOP", "S1 " + random(), "/shop"));
        create(item("FOOTER_SHOP", "S2 " + random(), "/shop"));
        JsonNode shop = data(mvc.perform(asSuper(get(BASE + "?menu=FOOTER_SHOP"))).andReturn());
        List<Long> ids = new ArrayList<>();
        shop.forEach(n -> ids.add(n.get("id").asLong()));
        List<Long> reversed = new ArrayList<>(ids);
        Collections.reverse(reversed);

        JsonNode result = data(mvc.perform(superJson(put(BASE + "/reorder"), map("menu", "FOOTER_SHOP", "ids",
                reversed))).andExpect(status().isOk()).andReturn());
        List<Long> after = new ArrayList<>();
        result.forEach(n -> after.add(n.get("id").asLong()));
        assertThat(after).isEqualTo(reversed);

        // the public config follows the new order
        JsonNode cfg = data(mvc.perform(get("/api/v1/site/config")).andReturn());
        assertThat(cfg.at("/menus/FOOTER_SHOP/0/label").asText()).isEqualTo(shop.get(shop.size() - 1).get("label").asText());

        mvc.perform(superJson(put(BASE + "/reorder"), map("menu", "FOOTER_SHOP", "ids",
                reversed.subList(1, reversed.size())))).andExpect(status().isBadRequest());
        JsonNode header = data(mvc.perform(asSuper(get(BASE + "?menu=HEADER"))).andReturn());
        List<Long> foreign = new ArrayList<>(reversed);
        foreign.add(header.get(0).get("id").asLong());
        mvc.perform(superJson(put(BASE + "/reorder"), map("menu", "FOOTER_SHOP", "ids", foreign)))
                .andExpect(status().isBadRequest());
    }
}
