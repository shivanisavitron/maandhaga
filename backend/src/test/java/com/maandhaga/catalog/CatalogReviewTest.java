package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.Review;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.service.ReviewService;
import com.maandhaga.support.TestAuth;

/** Review rules: verified purchasers only, one per product, PENDING until approved, rating aggregate. */
@Transactional
class CatalogReviewTest extends AbstractCatalogTest {

    @Autowired ReviewRepository reviewRepository;
    @Autowired ReviewService reviewService;

    private Product product;
    private ProductVariant variant;

    @BeforeEach
    void fixtures() {
        var category = newCategory("Review Cat", null, true);
        product = newProduct(category, "Reviewed " + random(), "1000", "800", null);
        variant = newVariant(product, "M", "Red", 5);
    }

    private TestAuth.TestUser buyer(OrderStatus orderStatus) {
        TestAuth.TestUser user = testAuth.newCustomer();
        User entity = userRepository.findById(user.id()).orElseThrow();
        newOrderItem(entity, variant, orderStatus);
        return user;
    }

    private MockHttpServletRequestBuilder review(TestAuth.TestUser user, Long productId, Object body) throws Exception {
        MockHttpServletRequestBuilder b = post("/api/v1/products/" + productId + "/reviews")
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        return user == null ? b : b.header("Authorization", user.bearer());
    }

    @Test
    void verifiedPurchaserCanReviewOnceAndTheReviewStartsPending() throws Exception {
        TestAuth.TestUser user = buyer(OrderStatus.DELIVERED);
        Map<String, Object> body = Map.of("rating", 5, "title", "Lovely", "body", "Great fabric and fit");

        mvc.perform(review(user, product.getId(), body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.rating").value(5))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.verifiedPurchase").value(true))
                .andExpect(jsonPath("$.data.title").value("Lovely"));

        Review stored = reviewRepository.findByUserIdAndProductId(user.id(), product.getId()).orElseThrow();
        assertThat(stored.getStatus()).isEqualTo(ReviewStatus.PENDING);
        assertThat(stored.getOrderItem()).isNotNull();

        mvc.perform(review(user, product.getId(), body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("REVIEW_ALREADY_EXISTS"));
        assertThat(reviewRepository.countByStatus(ReviewStatus.PENDING)).isGreaterThanOrEqualTo(1);
    }

    @Test
    void customersWithoutADeliveredOrderCannotReview() throws Exception {
        TestAuth.TestUser never = testAuth.newCustomer();
        mvc.perform(review(never, product.getId(), Map.of("rating", 4)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("NOT_VERIFIED_PURCHASER"));

        TestAuth.TestUser notYet = buyer(OrderStatus.SHIPPED);
        mvc.perform(review(notYet, product.getId(), Map.of("rating", 4)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("NOT_VERIFIED_PURCHASER"));

        TestAuth.TestUser cancelled = buyer(OrderStatus.CANCELLED);
        mvc.perform(review(cancelled, product.getId(), Map.of("rating", 4)))
                .andExpect(status().isUnprocessableEntity());
        assertThat(reviewRepository.existsByUserIdAndProductId(never.id(), product.getId())).isFalse();
    }

    @Test
    void anonymousAndInvalidRequestsAreRejected() throws Exception {
        mvc.perform(review(null, product.getId(), Map.of("rating", 5))).andExpect(status().isUnauthorized());

        TestAuth.TestUser user = buyer(OrderStatus.DELIVERED);
        mvc.perform(review(user, product.getId(), Map.of("rating", 0)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(review(user, product.getId(), Map.of("rating", 6)))
                .andExpect(status().isBadRequest());
        mvc.perform(review(user, product.getId(), Map.of("rating", 5, "title", "x".repeat(151))))
                .andExpect(status().isBadRequest());
        mvc.perform(review(user, 987654321L, Map.of("rating", 5)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("PRODUCT_NOT_FOUND"));

        product.setStatus(ProductStatus.ARCHIVED);
        productRepository.saveAndFlush(product);
        mvc.perform(review(user, product.getId(), Map.of("rating", 5))).andExpect(status().isNotFound());
    }

    @Test
    void onlyApprovedReviewsAreListedAndTheAggregateIsRecomputed() throws Exception {
        TestAuth.TestUser a = buyer(OrderStatus.DELIVERED);
        TestAuth.TestUser b = buyer(OrderStatus.DELIVERED);
        TestAuth.TestUser c = buyer(OrderStatus.DELIVERED);
        mvc.perform(review(a, product.getId(), Map.of("rating", 5, "title", "Five"))).andExpect(status().isCreated());
        mvc.perform(review(b, product.getId(), Map.of("rating", 4, "title", "Four"))).andExpect(status().isCreated());
        mvc.perform(review(c, product.getId(), Map.of("rating", 1, "title", "One"))).andExpect(status().isCreated());

        String url = "/api/v1/products/" + product.getSlug() + "/reviews";
        mvc.perform(get(url)).andExpect(status().isOk()).andExpect(jsonPath("$.data.totalItems").value(0));

        Review ra = reviewRepository.findByUserIdAndProductId(a.id(), product.getId()).orElseThrow();
        Review rb = reviewRepository.findByUserIdAndProductId(b.id(), product.getId()).orElseThrow();
        Review rc = reviewRepository.findByUserIdAndProductId(c.id(), product.getId()).orElseThrow();
        ra.setStatus(ReviewStatus.APPROVED);
        rb.setStatus(ReviewStatus.APPROVED);
        rc.setStatus(ReviewStatus.REJECTED);
        reviewRepository.saveAllAndFlush(java.util.List.of(ra, rb, rc));

        reviewService.recomputeProductRating(product.getId());

        JsonNode page = data(mvc.perform(get(url)).andExpect(status().isOk()).andReturn());
        assertThat(page.get("totalItems").asLong()).isEqualTo(2);
        assertThat(page.get("items").get(0).get("status").asText()).isEqualTo("APPROVED");
        for (JsonNode item : page.get("items")) {
            assertThat(item.get("reviewerName").asText()).doesNotContain("@");
            assertThat(item.get("verifiedPurchase").asBoolean()).isTrue();
            assertThat(item.has("email")).isFalse();
        }

        JsonNode detail = data(mvc.perform(get("/api/v1/products/" + product.getSlug())).andReturn());
        assertThat(detail.get("avgRating").decimalValue()).isEqualByComparingTo("4.50");
        assertThat(detail.get("reviewCount").asInt()).isEqualTo(2);

        // moderation rejects the other one: aggregate follows
        ra = reviewRepository.findById(ra.getId()).orElseThrow();
        ra.setStatus(ReviewStatus.REJECTED);
        reviewRepository.saveAndFlush(ra);
        reviewService.recomputeProductRating(product.getId());
        JsonNode after = data(mvc.perform(get("/api/v1/products/" + product.getSlug())).andReturn());
        assertThat(after.get("avgRating").decimalValue()).isEqualByComparingTo("4.00");
        assertThat(after.get("reviewCount").asInt()).isEqualTo(1);

        rb = reviewRepository.findById(rb.getId()).orElseThrow();
        rb.setStatus(ReviewStatus.REJECTED);
        reviewRepository.saveAndFlush(rb);
        reviewService.recomputeProductRating(product.getId());
        JsonNode none = data(mvc.perform(get("/api/v1/products/" + product.getSlug())).andReturn());
        assertThat(none.get("avgRating").decimalValue()).isEqualByComparingTo("0");
        assertThat(none.get("reviewCount").asInt()).isZero();
    }

    @Test
    void reviewListIsPagedNewestFirst() throws Exception {
        for (int i = 1; i <= 3; i++) {
            TestAuth.TestUser u = buyer(OrderStatus.DELIVERED);
            mvc.perform(review(u, product.getId(), Map.of("rating", i, "title", "R" + i))).andExpect(status().isCreated());
            Review r = reviewRepository.findByUserIdAndProductId(u.id(), product.getId()).orElseThrow();
            r.setStatus(ReviewStatus.APPROVED);
            reviewRepository.saveAndFlush(r);
            Thread.sleep(5);
        }
        String url = "/api/v1/products/" + product.getSlug() + "/reviews";
        JsonNode first = data(mvc.perform(get(url).param("size", "2")).andReturn());
        assertThat(first.get("items")).hasSize(2);
        assertThat(first.get("totalPages").asInt()).isEqualTo(2);
        assertThat(first.get("items").get(0).get("title").asText()).isEqualTo("R3");
        JsonNode second = data(mvc.perform(get(url).param("size", "2").param("page", "1")).andReturn());
        assertThat(second.get("items")).hasSize(1);
        assertThat(second.get("items").get(0).get("title").asText()).isEqualTo("R1");
    }
}
