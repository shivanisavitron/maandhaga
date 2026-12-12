package com.maandhaga.adminops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.Review;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.support.TestAuth;

class AdminOpsReviewTest extends AbstractAdminOpsTest {

    @Autowired ReviewRepository reviewRepository;

    private Product product;

    @BeforeEach
    void fixtures() {
        product = newProduct("Reviewed");
    }

    private Review review(int rating, ReviewStatus status) {
        TestAuth.TestUser reviewer = testAuth.newCustomer();
        Review r = new Review();
        r.setProduct(product);
        r.setUser(user(reviewer));
        r.setRating(rating);
        r.setTitle("Title " + rating);
        r.setBody("Body " + random());
        r.setStatus(status);
        return reviewRepository.saveAndFlush(r);
    }

    private void moderate(Long id, String status) throws Exception {
        mvc.perform(json(patch("/api/v1/admin/reviews/" + id), Map.of("status", status)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(id))
                .andExpect(jsonPath("$.data.status").value(status));
    }

    private void assertRating(String avg, int count) {
        Product p = productRepository.findById(product.getId()).orElseThrow();
        assertThat(p.getAvgRating()).isEqualByComparingTo(new BigDecimal(avg));
        assertThat(p.getReviewCount()).isEqualTo(count);
    }

    @Test
    void approvingRejectingAndDeletingKeepTheProductRatingInSync() throws Exception {
        Long r1 = review(5, ReviewStatus.PENDING).getId();
        Long r2 = review(4, ReviewStatus.PENDING).getId();
        Long r3 = review(2, ReviewStatus.PENDING).getId();
        assertRating("0.00", 0);

        moderate(r1, "APPROVED");
        assertRating("5.00", 1);
        moderate(r2, "APPROVED");
        assertRating("4.50", 2);
        moderate(r3, "APPROVED");
        assertRating("3.67", 3); // 11 / 3 = 3.666... HALF_UP

        // an approved review that gets rejected leaves the aggregate
        moderate(r1, "REJECTED");
        assertRating("3.00", 2);
        // re-approving the same status is idempotent
        moderate(r2, "APPROVED");
        assertRating("3.00", 2);

        mvc.perform(asAdmin(delete("/api/v1/admin/reviews/" + r2))).andExpect(status().isOk());
        assertThat(reviewRepository.findById(r2)).isEmpty();
        assertRating("2.00", 1);

        // deleting a pending/rejected review does not change anything else
        mvc.perform(asAdmin(delete("/api/v1/admin/reviews/" + r1))).andExpect(status().isOk());
        assertRating("2.00", 1);

        moderate(r3, "REJECTED");
        assertRating("0.00", 0);
    }

    @Test
    void moderationResponseCarriesProductAndReviewerButNoSecrets() throws Exception {
        Review r = review(3, ReviewStatus.PENDING);
        mvc.perform(json(patch("/api/v1/admin/reviews/" + r.getId()), Map.of("status", "APPROVED")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rating").value(3))
                .andExpect(jsonPath("$.data.verifiedPurchase").value(false))
                .andExpect(jsonPath("$.data.product.id").value(product.getId()))
                .andExpect(jsonPath("$.data.product.slug").value(product.getSlug()))
                .andExpect(jsonPath("$.data.reviewer.email").value(r.getUser().getEmail()))
                .andExpect(jsonPath("$.data.reviewer.passwordHash").doesNotExist());
    }

    @Test
    void listFiltersByStatusAndShowsProductInfo() throws Exception {
        Review pending = review(4, ReviewStatus.PENDING);
        Review approved = review(5, ReviewStatus.APPROVED);
        Review rejected = review(1, ReviewStatus.REJECTED);

        JsonNode pend = data(mvc.perform(asAdmin(get("/api/v1/admin/reviews"))
                .param("status", "PENDING").param("size", "100")).andExpect(status().isOk()).andReturn());
        assertThat(idsOf(pend)).contains(pending.getId()).doesNotContain(approved.getId(), rejected.getId());
        for (JsonNode item : pend.get("items")) {
            assertThat(item.get("status").asText()).isEqualTo("PENDING");
            assertThat(item.get("product").get("name").asText()).isNotEmpty();
            assertThat(item.get("reviewer").get("email").asText()).isNotEmpty();
        }
        JsonNode mine = null;
        for (JsonNode item : pend.get("items")) {
            if (item.get("id").asLong() == pending.getId()) {
                mine = item;
            }
        }
        assertThat(mine.get("product").get("id").asLong()).isEqualTo(product.getId());
        assertThat(mine.get("product").get("name").asText()).isEqualTo(product.getName());
        assertThat(mine.get("title").asText()).isEqualTo("Title 4");

        JsonNode all = data(mvc.perform(asAdmin(get("/api/v1/admin/reviews")).param("size", "100"))
                .andExpect(status().isOk()).andReturn());
        assertThat(idsOf(all)).contains(pending.getId(), approved.getId(), rejected.getId());
        assertThat(all.get("totalItems").asLong()).isGreaterThanOrEqualTo(3);

        JsonNode paged = data(mvc.perform(asAdmin(get("/api/v1/admin/reviews"))
                .param("status", "REJECTED").param("size", "1").param("page", "0"))
                .andExpect(status().isOk()).andReturn());
        assertThat(paged.get("items")).hasSize(1);
        assertThat(paged.get("size").asInt()).isEqualTo(1);

        mvc.perform(asAdmin(get("/api/v1/admin/reviews")).param("status", "NOPE")).andExpect(status().isBadRequest());
    }

    @Test
    void invalidTargetsAndMissingReviewsAreRejected() throws Exception {
        Review r = review(3, ReviewStatus.PENDING);
        mvc.perform(json(patch("/api/v1/admin/reviews/" + r.getId()), Map.of("status", "PENDING")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REVIEW_STATUS"));
        mvc.perform(asAdmin(patch("/api/v1/admin/reviews/" + r.getId())).contentType(MediaType.APPLICATION_JSON)
                .content("{}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(asAdmin(patch("/api/v1/admin/reviews/" + r.getId())).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"MAYBE\"}")).andExpect(status().isBadRequest());
        assertThat(reviewRepository.findById(r.getId()).orElseThrow().getStatus()).isEqualTo(ReviewStatus.PENDING);

        mvc.perform(json(patch("/api/v1/admin/reviews/987654321"), Map.of("status", "APPROVED")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("REVIEW_NOT_FOUND"));
        mvc.perform(asAdmin(delete("/api/v1/admin/reviews/987654321"))).andExpect(status().isNotFound());
    }

    private static java.util.List<Long> idsOf(JsonNode page) {
        java.util.List<Long> ids = new java.util.ArrayList<>();
        page.get("items").forEach(n -> ids.add(n.get("id").asLong()));
        return ids;
    }
}
