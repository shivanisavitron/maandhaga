package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

class CmsPageApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/pages";

    private static final String EVIL = "<h2>Our story</h2><p onclick=\"steal()\">Hello <strong>world</strong></p>"
            + "<script>alert('xss')</script><img src=\"x\" onerror=\"alert(1)\">"
            + "<a href=\"javascript:alert(1)\" onmouseover=\"x()\">bad</a>"
            + "<a href=\"https://example.com/ok\">good</a><iframe src=\"https://evil.example\"></iframe>"
            + "<style>body{display:none}</style><p style=\"color:red\">styled</p>";

    private Map<String, Object> page(String slug, String html) {
        return map("slug", slug, "title", "Title " + slug, "bodyHtml", html, "seoTitle", "SEO " + slug,
                "seoDescription", "Description");
    }

    @Test
    void bodyHtmlIsSanitisedOnCreateAndOnUpdate() throws Exception {
        String slug = "story-" + random();
        JsonNode created = data(mvc.perform(superJson(post(BASE), page(slug, EVIL))).andExpect(status().isCreated())
                .andReturn());
        String html = created.get("bodyHtml").asText();
        assertThat(html).contains("<h2>Our story</h2>").contains("<strong>world</strong>")
                .contains("href=\"https://example.com/ok\"");
        assertThat(html.toLowerCase()).doesNotContain("<script").doesNotContain("alert(").doesNotContain("onclick")
                .doesNotContain("onerror").doesNotContain("onmouseover").doesNotContain("javascript:")
                .doesNotContain("<iframe").doesNotContain("<style").doesNotContain("style=")
                .doesNotContain("display:none");

        long id = created.get("id").asLong();
        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), page(slug,
                "<p>Fine</p><script>bad()</script>"))).andExpect(status().isOk()).andReturn());
        assertThat(updated.get("bodyHtml").asText()).isEqualTo("<p>Fine</p>");
    }

    @Test
    void publicEndpointServesTheSanitisedBodyOfPublishedPagesOnly() throws Exception {
        String slug = "pub-" + random();
        long id = data(mvc.perform(superJson(post(BASE), page(slug, "<p>Hi</p><script>x()</script>")))
                .andExpect(status().isCreated()).andReturn()).get("id").asLong();
        JsonNode pub = data(mvc.perform(get("/api/v1/pages/" + slug)).andExpect(status().isOk()).andReturn());
        assertThat(pub.get("slug").asText()).isEqualTo(slug);
        assertThat(pub.get("title").asText()).isEqualTo("Title " + slug);
        assertThat(pub.get("bodyHtml").asText()).isEqualTo("<p>Hi</p>");
        assertThat(pub.get("seoTitle").asText()).isEqualTo("SEO " + slug);
        assertThat(pub.has("id")).isFalse();
        assertThat(pub.has("published")).isFalse();

        Map<String, Object> draft = page(slug, "<p>Hi</p>");
        draft.put("published", false);
        mvc.perform(superJson(put(BASE + "/" + id), draft)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/pages/" + slug)).andExpect(status().isNotFound());
        // the admin still sees the draft
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isOk());

        mvc.perform(get("/api/v1/pages/does-not-exist-" + random())).andExpect(status().isNotFound());
    }

    @Test
    void seededPoliciesAreServedPublicly() throws Exception {
        for (String slug : new String[] {"shipping-policy", "return-policy", "privacy-policy", "terms", "about",
                "contact"}) {
            JsonNode d = data(mvc.perform(get("/api/v1/pages/" + slug)).andExpect(status().isOk()).andReturn());
            assertThat(d.get("bodyHtml").asText()).isNotBlank();
        }
    }

    @Test
    void slugRulesAndConflicts() throws Exception {
        String slug = "dup-" + random();
        mvc.perform(superJson(post(BASE), page(slug, "<p>1</p>"))).andExpect(status().isCreated());
        JsonNode conflict = body(mvc.perform(superJson(post(BASE), page(slug, "<p>2</p>")))
                .andExpect(status().isConflict()).andReturn());
        assertThat(conflict.at("/error/code").asText()).isEqualTo("SLUG_TAKEN");
        mvc.perform(superJson(post(BASE), page("Bad Slug!", "<p>x</p>"))).andExpect(status().isBadRequest());
        mvc.perform(superJson(post(BASE), map("slug", "", "title", "x"))).andExpect(status().isBadRequest());

        long other = data(mvc.perform(superJson(post(BASE), page("other-" + random(), "<p>3</p>")))
                .andExpect(status().isCreated()).andReturn()).get("id").asLong();
        mvc.perform(superJson(put(BASE + "/" + other), page(slug, "<p>3</p>"))).andExpect(status().isConflict());
    }

    @Test
    void deleteAndListAndNotFound() throws Exception {
        String slug = "del-" + random();
        long id = data(mvc.perform(superJson(post(BASE), page(slug, "<p>x</p>"))).andExpect(status().isCreated())
                .andReturn()).get("id").asLong();
        JsonNode list = data(mvc.perform(asSuper(get(BASE))).andExpect(status().isOk()).andReturn());
        boolean found = false;
        for (JsonNode p : list) {
            found |= slug.equals(p.get("slug").asText());
        }
        assertThat(found).isTrue();
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isNotFound());
        mvc.perform(superJson(put(BASE + "/999999999"), page("nope", "<p>x</p>"))).andExpect(status().isNotFound());
    }
}
