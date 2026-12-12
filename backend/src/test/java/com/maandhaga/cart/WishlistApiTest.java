package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.support.TestAuth.TestUser;

@Transactional
class WishlistApiTest extends AbstractCartTest {

    private static final String WISHLIST = "/api/v1/wishlist";

    @Test
    void anonymousUsersCannotUseTheWishlist() throws Exception {
        mvc.perform(get(WISHLIST)).andExpect(status().isUnauthorized());
    }

    @Test
    void emptyWishlist() throws Exception {
        TestUser user = testAuth.newCustomer();
        JsonNode w = data(getAs(user.token(), WISHLIST).andExpect(status().isOk()));
        assertThat(w.get("items")).isEmpty();
        assertThat(w.get("count").asInt()).isZero();
    }

    @Test
    void addIsIdempotentAndReturnsProductCardsNewestFirst() throws Exception {
        TestUser user = testAuth.newCustomer();
        Product first = newProduct("999.00", null);
        newImage(first, "/placeholders/product-1.svg", true);
        newVariant(first, "M", "Red", 4);
        Product second = newProduct("1499.00", null);
        newVariant(second, "M", "Red", 0); // out of stock -> inStock=false

        postAs(user.token(), WISHLIST + "/items", Map.of("productId", first.getId())).andExpect(status().isOk());
        postAs(user.token(), WISHLIST + "/items", Map.of("productId", first.getId())).andExpect(status().isOk());
        JsonNode w = data(postAs(user.token(), WISHLIST + "/items", Map.of("productId", second.getId()))
                .andExpect(status().isOk()));

        assertThat(w.get("count").asInt()).isEqualTo(2);
        JsonNode newest = w.get("items").get(0);
        assertThat(newest.get("id").asLong()).isEqualTo(second.getId());
        assertThat(newest.get("inStock").asBoolean()).isFalse();
        assertThat(newest.get("price").decimalValue()).isEqualByComparingTo("1499.00");
        JsonNode older = w.get("items").get(1);
        assertThat(older.get("slug").asText()).isEqualTo(first.getSlug());
        assertThat(older.get("name").asText()).isEqualTo(first.getName());
        assertThat(older.get("imageUrl").asText()).isEqualTo("/placeholders/product-1.svg");
        assertThat(older.get("inStock").asBoolean()).isTrue();

        assertThat(data(getAs(user.token(), WISHLIST)).get("items")).hasSize(2);
    }

    @Test
    void removeIsIdempotentAndWishlistsArePerUser() throws Exception {
        TestUser alice = testAuth.newCustomer();
        TestUser bob = testAuth.newCustomer();
        Product p = newProduct("500", null);
        newVariant(p, "M", "Red", 4);
        postAs(alice.token(), WISHLIST + "/items", Map.of("productId", p.getId())).andExpect(status().isOk());

        assertThat(data(getAs(bob.token(), WISHLIST)).get("items")).isEmpty();
        deleteAs(bob.token(), WISHLIST + "/items/" + p.getId()).andExpect(status().isOk());
        assertThat(data(getAs(alice.token(), WISHLIST)).get("items")).hasSize(1);

        assertThat(data(deleteAs(alice.token(), WISHLIST + "/items/" + p.getId()).andExpect(status().isOk()))
                .get("items")).isEmpty();
        deleteAs(alice.token(), WISHLIST + "/items/" + p.getId()).andExpect(status().isOk());
    }

    @Test
    void onlyActiveExistingProductsCanBeAddedAndInvalidBodiesAre400() throws Exception {
        TestUser user = testAuth.newCustomer();
        Product draft = newProduct("500", pp -> pp.setStatus(ProductStatus.DRAFT));
        postAs(user.token(), WISHLIST + "/items", Map.of("productId", draft.getId())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_NOT_FOUND"));
        postAs(user.token(), WISHLIST + "/items", Map.of("productId", 999_999_999L)).andExpect(status().isNotFound());
        postAs(user.token(), WISHLIST + "/items", Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void productsThatStopBeingActiveDisappearFromTheCards() throws Exception {
        TestUser user = testAuth.newCustomer();
        Product p = newProduct("500", null);
        newVariant(p, "M", "Red", 4);
        postAs(user.token(), WISHLIST + "/items", Map.of("productId", p.getId())).andExpect(status().isOk());
        p.setStatus(ProductStatus.ARCHIVED);
        productRepository.saveAndFlush(p);
        JsonNode w = data(getAs(user.token(), WISHLIST).andExpect(status().isOk()));
        assertThat(w.get("items")).isEmpty();
        assertThat(w.get("count").asInt()).isZero();
    }
}
