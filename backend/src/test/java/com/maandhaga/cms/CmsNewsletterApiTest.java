package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.repository.NewsletterSubscriberRepository;

class CmsNewsletterApiTest extends AbstractCmsApiTest {

    private static final String URL = "/api/v1/newsletter/subscribe";

    @Autowired NewsletterSubscriberRepository repository;

    /** Every call comes from a fresh client IP unless {@code ip} is given, so the per-IP limiter never trips. */
    private MockHttpServletRequestBuilder subscribe(String email, String ip) throws Exception {
        return post(URL).with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("email", email)));
    }

    private static String newIp() {
        return "10." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250) + "."
                + (int) (Math.random() * 250);
    }

    @Test
    void subscribingCreatesALowerCasedSubscriberAndNeedsNoLogin() throws Exception {
        String email = "  Reader." + random() + "@Example.COM ";
        MvcResult r = mvc.perform(subscribe(email, newIp())).andExpect(status().isOk()).andReturn();
        JsonNode data = data(r);
        assertThat(data.get("subscribed").asBoolean()).isTrue();
        assertThat(data.get("message").asText()).isNotBlank();
        NewsletterSubscriber s = repository.findByEmailIgnoreCase(email.trim()).orElseThrow();
        assertThat(s.getEmail()).isEqualTo(email.trim().toLowerCase());
        assertThat(s.getStatus()).isEqualTo(NewsletterStatus.SUBSCRIBED);
        assertThat(s.getSubscribedAt()).isNotNull();
    }

    @Test
    void repeatedSubscriptionIsIdempotent() throws Exception {
        String email = "again." + random() + "@example.com";
        String first = mvc.perform(subscribe(email, newIp())).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        String second = mvc.perform(subscribe(email.toUpperCase(), newIp())).andExpect(status().isOk()).andReturn()
                .getResponse().getContentAsString();
        assertThat(body(mvc.perform(subscribe(email, newIp())).andReturn()).at("/data/subscribed").asBoolean()).isTrue();
        // identical outward result: nothing reveals that the address was already known
        assertThat(objectMapper.readTree(second).get("data")).isEqualTo(objectMapper.readTree(first).get("data"));
        assertThat(repository.findAll().stream().filter(s -> s.getEmail().equals(email)).count()).isEqualTo(1);
    }

    @Test
    void anUnsubscribedAddressIsResubscribed() throws Exception {
        String email = "back." + random() + "@example.com";
        mvc.perform(subscribe(email, newIp())).andExpect(status().isOk());
        NewsletterSubscriber s = repository.findByEmailIgnoreCase(email).orElseThrow();
        s.setStatus(NewsletterStatus.UNSUBSCRIBED);
        s.setUnsubscribedAt(Instant.now());
        repository.saveAndFlush(s);

        mvc.perform(subscribe(email, newIp())).andExpect(status().isOk());
        NewsletterSubscriber again = repository.findByEmailIgnoreCase(email).orElseThrow();
        assertThat(again.getStatus()).isEqualTo(NewsletterStatus.SUBSCRIBED);
        assertThat(again.getUnsubscribedAt()).isNull();
    }

    @Test
    void invalidEmailsAreRejectedWithAFieldError() throws Exception {
        for (String bad : new String[] {"", "   ", "plainaddress", "a@b", "@example.com", "a b@example.com",
                "x@".repeat(2) + "example.com"}) {
            MvcResult r = mvc.perform(subscribe(bad, newIp())).andExpect(status().isBadRequest()).andReturn();
            assertThat(body(r).at("/error/code").asText()).as(bad).isEqualTo("VALIDATION_FAILED");
            assertThat(body(r).at("/error/fieldErrors/0/field").asText()).isEqualTo("email");
        }
        mvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aSingleClientIsRateLimited() throws Exception {
        String ip = newIp();
        for (int i = 0; i < 10; i++) {
            mvc.perform(subscribe("limit" + i + "." + random() + "@example.com", ip)).andExpect(status().isOk());
        }
        MvcResult r = mvc.perform(subscribe("limit-extra." + random() + "@example.com", ip))
                .andExpect(status().isTooManyRequests()).andReturn();
        assertThat(body(r).at("/error/code").asText()).isEqualTo("TOO_MANY_ATTEMPTS");
        // another client is not affected
        mvc.perform(subscribe("other." + random() + "@example.com", newIp())).andExpect(status().isOk());
    }
}
