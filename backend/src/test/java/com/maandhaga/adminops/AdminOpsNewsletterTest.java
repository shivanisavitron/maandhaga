package com.maandhaga.adminops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.repository.NewsletterSubscriberRepository;

class AdminOpsNewsletterTest extends AbstractAdminOpsTest {

    @Autowired NewsletterSubscriberRepository repository;

    private NewsletterSubscriber subscriber(String email, NewsletterStatus status, Instant at) {
        NewsletterSubscriber s = new NewsletterSubscriber();
        s.setEmail(email);
        s.setStatus(status);
        s.setSubscribedAt(at);
        if (status == NewsletterStatus.UNSUBSCRIBED) {
            s.setUnsubscribedAt(at.plus(1, ChronoUnit.HOURS));
        }
        return repository.saveAndFlush(s);
    }

    private static List<String> emails(JsonNode page) {
        List<String> out = new ArrayList<>();
        page.get("items").forEach(n -> out.add(n.get("email").asText()));
        return out;
    }

    @Test
    void listFiltersByStatusAndSearchAndIsNewestFirst() throws Exception {
        String tag = random();
        Instant base = Instant.now().plus(3650, ChronoUnit.DAYS);
        subscriber("old-" + tag + "@x.test", NewsletterStatus.SUBSCRIBED, base);
        subscriber("new-" + tag + "@x.test", NewsletterStatus.SUBSCRIBED, base.plus(1, ChronoUnit.DAYS));
        subscriber("gone-" + tag + "@x.test", NewsletterStatus.UNSUBSCRIBED, base.plus(2, ChronoUnit.DAYS));

        JsonNode all = data(mvc.perform(asAdmin(get("/api/v1/admin/newsletter")).param("q", tag.toUpperCase()))
                .andExpect(status().isOk()).andReturn());
        assertThat(emails(all)).containsExactly("gone-" + tag + "@x.test", "new-" + tag + "@x.test",
                "old-" + tag + "@x.test");
        assertThat(all.get("items").get(0).get("status").asText()).isEqualTo("UNSUBSCRIBED");
        assertThat(all.get("items").get(0).get("unsubscribedAt").asText()).isNotEmpty();
        assertThat(all.get("totalItems").asLong()).isEqualTo(3);

        JsonNode subscribed = data(mvc.perform(asAdmin(get("/api/v1/admin/newsletter"))
                .param("q", tag).param("status", "SUBSCRIBED")).andExpect(status().isOk()).andReturn());
        assertThat(emails(subscribed)).containsExactly("new-" + tag + "@x.test", "old-" + tag + "@x.test");

        JsonNode paged = data(mvc.perform(asAdmin(get("/api/v1/admin/newsletter"))
                .param("q", tag).param("size", "2").param("page", "1")).andExpect(status().isOk()).andReturn());
        assertThat(emails(paged)).containsExactly("old-" + tag + "@x.test");
        assertThat(paged.get("totalPages").asInt()).isEqualTo(2);

        mvc.perform(asAdmin(get("/api/v1/admin/newsletter")).param("status", "BOUNCED"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void exportIsEscapedCsvWithDownloadHeaders() throws Exception {
        String tag = random();
        Instant at = Instant.parse("2026-01-02T03:04:05Z");
        subscriber("plain-" + tag + "@x.test", NewsletterStatus.SUBSCRIBED, at);
        subscriber("\"quoted,comma-" + tag + "\"@x.test", NewsletterStatus.SUBSCRIBED, at);
        subscriber("=cmd-" + tag + "@x.test", NewsletterStatus.UNSUBSCRIBED, at);

        MvcResult result = mvc.perform(asAdmin(get("/api/v1/admin/newsletter/export")))
                .andExpect(status().isOk()).andReturn();
        assertThat(result.getResponse().getContentType()).startsWith("text/csv");
        assertThat(result.getResponse().getContentType().toLowerCase()).contains("utf-8");
        assertThat(result.getResponse().getHeader("Content-Disposition"))
                .startsWith("attachment").contains("newsletter-subscribers-").contains(".csv");
        String csv = result.getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(csv).startsWith("email,status,subscribed_at,unsubscribed_at\r\n");
        assertThat(csv).contains("plain-" + tag + "@x.test,SUBSCRIBED,2026-01-02T03:04:05Z,\r\n");
        // comma and quotes: whole field quoted, inner quotes doubled
        assertThat(csv).contains("\"\"\"quoted,comma-" + tag + "\"\"@x.test\",SUBSCRIBED,2026-01-02T03:04:05Z,\r\n");
        // formula characters are neutralised
        assertThat(csv).contains("'=cmd-" + tag + "@x.test,UNSUBSCRIBED,2026-01-02T03:04:05Z,2026-01-02T04:04:05Z\r\n");
        assertThat(csv).doesNotContain(",=cmd-").doesNotContain("\n=cmd-");
    }

    @Test
    void exportHonoursStatusAndSearchFiltersAndPagesThroughEverything() throws Exception {
        String tag = random();
        Instant at = Instant.now();
        for (int i = 0; i < 3; i++) {
            subscriber("s" + i + "-" + tag + "@x.test", NewsletterStatus.SUBSCRIBED, at);
        }
        subscriber("u-" + tag + "@x.test", NewsletterStatus.UNSUBSCRIBED, at);

        String onlySubscribed = mvc.perform(asAdmin(get("/api/v1/admin/newsletter/export"))
                .param("status", "SUBSCRIBED").param("q", tag)).andExpect(status().isOk()).andReturn()
                .getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(onlySubscribed.split("\r\n")).hasSize(4); // header + 3
        assertThat(onlySubscribed).doesNotContain("u-" + tag);

        String everything = mvc.perform(asAdmin(get("/api/v1/admin/newsletter/export")).param("q", tag))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(everything.split("\r\n")).hasSize(5);
    }

    @Test
    void exportOfNoMatchesIsJustTheHeader() throws Exception {
        String csv = mvc.perform(asAdmin(get("/api/v1/admin/newsletter/export")).param("q", "nomatch-" + random()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).isEqualTo("email,status,subscribed_at,unsubscribed_at\r\n");
    }
}
