package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.OrderStatus;

class CatalogAdminApiTest extends AbstractAdminCatalogTest {

    // ------------------------------------------------------------------------------------ security

    @Test
    void adminEndpointsRejectCustomersAndAnonymousCallers() throws Exception {
        String customer = testAuth.newCustomer().bearer();
        List<MockHttpServletRequestBuilder> calls = List.of(
                get("/api/v1/admin/products"), post("/api/v1/admin/products").contentType(MediaType.APPLICATION_JSON).content("{}"),
                get("/api/v1/admin/products/1"), delete("/api/v1/admin/products/1"),
                patch("/api/v1/admin/products/1/status").contentType(MediaType.APPLICATION_JSON).content("{}"),
                get("/api/v1/admin/categories"), post("/api/v1/admin/categories").contentType(MediaType.APPLICATION_JSON).content("{}"),
                get("/api/v1/admin/sizes"), get("/api/v1/admin/colors"),
                get("/api/v1/admin/inventory"), get("/api/v1/admin/inventory/low-stock"),
                patch("/api/v1/admin/inventory/1").contentType(MediaType.APPLICATION_JSON).content("{}"),
                get("/api/v1/admin/inventory/1/movements"),
                get("/api/v1/admin/media"), delete("/api/v1/admin/media/1"));
        for (MockHttpServletRequestBuilder call : calls) {
            mvc.perform(call.header("Authorization", customer)).andExpect(status().isForbidden());
        }
        MockHttpServletRequestBuilder anonymous = get("/api/v1/admin/products");
        mvc.perform(anonymous).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/inventory")).andExpect(status().isUnauthorized());
        mvc.perform(asAdmin(get("/api/v1/admin/products"))).andExpect(status().isOk());
        String superAdmin = testAuth.newSuperAdmin().bearer();
        mvc.perform(get("/api/v1/admin/products").header("Authorization", superAdmin)).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------------------------ products

    @Test
    void createProductWithNestedVariantsAndInitialStock() throws Exception {
        Map<String, Object> second = variant(sizeS, colorBlue, 3);
        second.put("lowStockThreshold", 4);
        second.put("priceOverride", "900");
        JsonNode p = createProduct(productBody("Aurora Kurti " + tag, "2000", "1500",
                List.of(variant(sizeM, colorRed, 12), second)));

        assertThat(p.get("slug").asText()).isEqualTo("aurora-kurti-" + tag);
        assertThat(p.get("skuBase").asText()).matches("MD-[A-Z]{3}-[A-Z0-9]{6}");
        assertThat(p.get("status").asText()).isEqualTo("DRAFT");
        assertThat(p.get("discountPct").decimalValue()).isEqualByComparingTo("25");
        assertThat(p.get("categoryId").asLong()).isEqualTo(category.getId());
        JsonNode variants = p.get("variants");
        assertThat(variants).hasSize(2);
        assertThat(variants.get(0).get("sku").asText()).isEqualTo(p.get("skuBase").asText() + "-M-RED");
        assertThat(variants.get(0).get("onHand").asInt()).isEqualTo(12);
        assertThat(variants.get(0).get("available").asInt()).isEqualTo(12);
        assertThat(variants.get(1).get("lowStockThreshold").asInt()).isEqualTo(4);
        assertThat(variants.get(1).get("priceOverride").decimalValue()).isEqualByComparingTo("900");

        long variantId = variants.get(0).get("id").asLong();
        mvc.perform(asAdmin(get("/api/v1/admin/inventory/" + variantId + "/movements")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].type").value("ADJUST"))
                .andExpect(jsonPath("$.data.items[0].quantity").value(12))
                .andExpect(jsonPath("$.data.items[0].note").value("Initial stock"));
    }

    @Test
    void createProductValidatesInput() throws Exception {
        // sale price above MRP
        mvc.perform(jsonBody(post("/api/v1/admin/products"), productBody("Bad " + tag, "500", "600", null)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_PRICE"));
        // bean validation: blank name and zero price
        Map<String, Object> invalid = productBody(" ", "500", "0", null);
        mvc.perform(jsonBody(post("/api/v1/admin/products"), invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='name')]").exists())
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='salePrice')]").exists());
        // unknown category
        Map<String, Object> noCategory = productBody("Orphan " + tag, "500", "400", null);
        noCategory.put("categoryId", 987654321L);
        mvc.perform(jsonBody(post("/api/v1/admin/products"), noCategory))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("CATEGORY_NOT_FOUND"));
        // ACTIVE needs a variant
        Map<String, Object> active = productBody("Active " + tag, "500", "400", null);
        active.put("status", "ACTIVE");
        mvc.perform(jsonBody(post("/api/v1/admin/products"), active))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_NEEDS_VARIANT"));
        // the same size/colour twice
        mvc.perform(jsonBody(post("/api/v1/admin/products"), productBody("Dup " + tag, "500", "400",
                List.of(variant(sizeM, colorRed, 1), variant(sizeM, colorRed, 2)))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("DUPLICATE_VARIANT"));
        // override above MRP
        Map<String, Object> over = variant(sizeM, colorRed, 1);
        over.put("priceOverride", "999");
        mvc.perform(jsonBody(post("/api/v1/admin/products"), productBody("Over " + tag, "500", "400", List.of(over))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_PRICE"));
        // invalid sku base
        Map<String, Object> badSku = productBody("Sku " + tag, "500", "400", null);
        badSku.put("skuBase", "a b");
        mvc.perform(jsonBody(post("/api/v1/admin/products"), badSku))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_SKU"));
        // negative stock
        mvc.perform(jsonBody(post("/api/v1/admin/products"), productBody("Neg " + tag, "500", "400",
                List.of(variant(sizeM, colorRed, -1)))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void slugsAndSkusAreUnique() throws Exception {
        JsonNode first = createSimpleProduct();
        Map<String, Object> sameSlug = productBody("Other " + tag, "500", "400", null);
        sameSlug.put("slug", first.get("slug").asText());
        mvc.perform(jsonBody(post("/api/v1/admin/products"), sameSlug))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SLUG_TAKEN"));

        Map<String, Object> reserved = productBody("Reserved " + tag, "500", "400", null);
        reserved.put("slug", "suggest");
        mvc.perform(jsonBody(post("/api/v1/admin/products"), reserved))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SLUG_TAKEN"));

        Map<String, Object> sameSku = productBody("Sku Twin " + tag, "500", "400", null);
        sameSku.put("skuBase", first.get("skuBase").asText().toLowerCase());
        mvc.perform(jsonBody(post("/api/v1/admin/products"), sameSku))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SKU_TAKEN"));

        JsonNode sameName = createProduct(productBody("Simple " + tag, "1000", "800", null));
        assertThat(sameName.get("slug").asText()).as("auto slug avoids the clash").isEqualTo("simple-" + tag + "-2");
    }

    @Test
    void updateRecomputesDiscountAndRejectsStaleVersions() throws Exception {
        JsonNode created = createSimpleProduct();
        long id = created.get("id").asLong();
        Map<String, Object> update = productBody("Renamed " + tag, "1000", "700", null);
        update.put("version", created.get("version").asLong());
        update.put("featured", true);
        update.put("newArrival", true);
        MvcResult r = mvc.perform(jsonBody(put("/api/v1/admin/products/" + id), update))
                .andExpect(status().isOk()).andReturn();
        JsonNode updated = data(r);
        assertThat(updated.get("name").asText()).isEqualTo("Renamed " + tag);
        assertThat(updated.get("discountPct").decimalValue()).isEqualByComparingTo("30");
        assertThat(updated.get("featured").asBoolean()).isTrue();
        assertThat(updated.get("newArrival").asBoolean()).isTrue();
        assertThat(updated.get("slug").asText()).as("slug is kept").isEqualTo(created.get("slug").asText());
        assertThat(updated.get("skuBase").asText()).isEqualTo(created.get("skuBase").asText());

        // the first version is now stale
        productRepository.flush();
        mvc.perform(jsonBody(put("/api/v1/admin/products/" + id), staleCopy(update, 987L)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("STALE_PRODUCT"));

        // a price override above the new MRP is refused
        Map<String, Object> lower = productBody("Renamed " + tag, "500", "400", null);
        JsonNode overridden = data(mvc.perform(jsonBody(put("/api/v1/admin/products/" + id + "/variants/"
                + created.get("variants").get(0).get("id").asLong()),
                Map.of("priceOverride", "900", "active", true))).andExpect(status().isOk()).andReturn());
        assertThat(overridden.get("variants").get(0).get("priceOverride").decimalValue()).isEqualByComparingTo("900");
        mvc.perform(jsonBody(put("/api/v1/admin/products/" + id), lower))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_PRICE"));
    }

    private Map<String, Object> staleCopy(Map<String, Object> body, long version) {
        Map<String, Object> copy = new LinkedHashMap<>(body);
        copy.put("version", version);
        return copy;
    }

    @Test
    void statusPatchPublishesAndArchives() throws Exception {
        JsonNode created = createSimpleProduct();
        long id = created.get("id").asLong();
        String slug = created.get("slug").asText();
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isNotFound());

        mvc.perform(jsonBody(patch("/api/v1/admin/products/" + id + "/status"), Map.of("status", "ACTIVE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("ACTIVE"));
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inStock").value(true));

        mvc.perform(jsonBody(patch("/api/v1/admin/products/" + id + "/status"), Map.of("status", "ARCHIVED")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(status().isNotFound());

        mvc.perform(jsonBody(patch("/api/v1/admin/products/" + id + "/status"), Map.of("status", "PUBLISHED")))
                .andExpect(status().isBadRequest());

        JsonNode empty = createProduct(productBody("Empty " + tag, "500", "400", null));
        mvc.perform(jsonBody(patch("/api/v1/admin/products/" + empty.get("id").asLong() + "/status"),
                Map.of("status", "ACTIVE")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("PRODUCT_NEEDS_VARIANT"));
    }

    @Test
    void adminListSearchesBySkuAndFiltersByStatus() throws Exception {
        JsonNode created = createSimpleProduct();
        String variantSku = created.get("variants").get(0).get("sku").asText();

        MvcResult bySku = mvc.perform(asAdmin(get("/api/v1/admin/products").param("q", variantSku.toLowerCase())))
                .andExpect(status().isOk()).andReturn();
        JsonNode items = data(bySku).get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("id").asLong()).isEqualTo(created.get("id").asLong());
        assertThat(items.get(0).get("variantCount").asInt()).isEqualTo(1);
        assertThat(items.get(0).get("totalAvailable").asInt()).isEqualTo(10);
        assertThat(items.get(0).get("categoryName").asText()).isEqualTo(category.getName());

        mvc.perform(asAdmin(get("/api/v1/admin/products").param("q", "Simple " + tag).param("status", "ACTIVE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalItems").value(0));
        mvc.perform(asAdmin(get("/api/v1/admin/products").param("categoryId", String.valueOf(category.getId()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalItems").value(1));
        mvc.perform(asAdmin(get("/api/v1/admin/products/987654321"))).andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------------------------ variants

    @Test
    void variantLifecycleAddUpdateDeactivate() throws Exception {
        JsonNode created = createSimpleProduct();
        long id = created.get("id").asLong();
        String slug = created.get("slug").asText();
        mvc.perform(jsonBody(patch("/api/v1/admin/products/" + id + "/status"), Map.of("status", "ACTIVE")))
                .andExpect(status().isOk());

        Map<String, Object> add = variant(sizeS, colorBlue, 6);
        add.put("sku", "my-custom-sku-" + tag);
        MvcResult added = mvc.perform(jsonBody(post("/api/v1/admin/products/" + id + "/variants"), add))
                .andExpect(status().isCreated()).andReturn();
        JsonNode variants = data(added).get("variants");
        assertThat(variants).hasSize(2);
        JsonNode newVariant = variants.get(1);
        assertThat(newVariant.get("sku").asText()).isEqualTo(("my-custom-sku-" + tag).toUpperCase());
        long variantId = newVariant.get("id").asLong();

        mvc.perform(jsonBody(post("/api/v1/admin/products/" + id + "/variants"), add))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("VARIANT_EXISTS"));
        Map<String, Object> sameSku = variant(sizeM, colorBlue, 1);
        sameSku.put("sku", "MY-CUSTOM-SKU-" + tag);
        mvc.perform(jsonBody(post("/api/v1/admin/products/" + id + "/variants"), sameSku))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SKU_TAKEN"));

        Map<String, Object> change = new LinkedHashMap<>();
        change.put("priceOverride", "750");
        change.put("lowStockThreshold", 9);
        change.put("active", true);
        JsonNode changed = data(mvc.perform(jsonBody(put("/api/v1/admin/products/" + id + "/variants/" + variantId), change))
                .andExpect(status().isOk()).andReturn()).get("variants").get(1);
        assertThat(changed.get("priceOverride").decimalValue()).isEqualByComparingTo("750");
        assertThat(changed.get("lowStockThreshold").asInt()).isEqualTo(9);
        assertThat(changed.get("onHand").asInt()).as("stock untouched by a variant edit").isEqualTo(6);

        mvc.perform(get("/api/v1/products/" + slug)).andExpect(jsonPath("$.data.variants.length()").value(2));
        JsonNode after = data(mvc.perform(asAdmin(delete("/api/v1/admin/products/" + id + "/variants/" + variantId)))
                .andExpect(status().isOk()).andReturn());
        assertThat(after.get("variants").get(1).get("active").asBoolean()).isFalse();
        mvc.perform(get("/api/v1/products/" + slug)).andExpect(jsonPath("$.data.variants.length()").value(1));

        mvc.perform(asAdmin(delete("/api/v1/admin/products/" + id + "/variants/987654321")))
                .andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------------------------ delete / archive

    @Test
    void deletingAnOrderedProductArchivesItInstead() throws Exception {
        JsonNode fresh = createSimpleProduct();
        mvc.perform(asAdmin(delete("/api/v1/admin/products/" + fresh.get("id").asLong())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(true))
                .andExpect(jsonPath("$.data.archived").value(false));
        assertThat(productRepository.findById(fresh.get("id").asLong())).isEmpty();

        Product ordered = newProduct(category, "Ordered " + tag, "1000", "800", null);
        ProductVariant v = newVariant(ordered, "M", "Red", 4);
        newOrderItem(userRepository.findById(testAuth.newCustomer().id()).orElseThrow(), v, OrderStatus.PLACED);
        mvc.perform(asAdmin(delete("/api/v1/admin/products/" + ordered.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(false))
                .andExpect(jsonPath("$.data.archived").value(true));
        assertThat(productRepository.findById(ordered.getId()).orElseThrow().getStatus().name()).isEqualTo("ARCHIVED");
    }
}
