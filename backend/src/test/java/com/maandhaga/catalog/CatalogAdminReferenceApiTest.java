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
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;

/** Admin categories, sizes, colours and the inventory screens. */
class CatalogAdminReferenceApiTest extends AbstractAdminCatalogTest {

    // ------------------------------------------------------------------------------------ categories

    @Test
    void categoryCrudWithAutoSlugAndUniqueness() throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "Dupattas " + tag);
        body.put("description", "Scarves and dupattas");
        body.put("sortOrder", 7);
        body.put("showOnHome", true);
        MvcResult created = mvc.perform(jsonBody(post("/api/v1/admin/categories"), body))
                .andExpect(status().isCreated()).andReturn();
        JsonNode c = data(created);
        long id = c.get("id").asLong();
        assertThat(c.get("slug").asText()).isEqualTo("dupattas-" + tag);
        assertThat(c.get("active").asBoolean()).isTrue();
        assertThat(c.get("showOnHome").asBoolean()).isTrue();

        mvc.perform(jsonBody(post("/api/v1/admin/categories"), body))
                .andExpect(status().isCreated()); // same name gets slug "-2"
        Map<String, Object> clash = new LinkedHashMap<>(body);
        clash.put("slug", c.get("slug").asText());
        mvc.perform(jsonBody(post("/api/v1/admin/categories"), clash))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SLUG_TAKEN"));

        Map<String, Object> update = new LinkedHashMap<>(body);
        update.put("name", "Stoles " + tag);
        update.put("active", false);
        update.put("parentId", category.getId());
        mvc.perform(jsonBody(put("/api/v1/admin/categories/" + id), update))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Stoles " + tag))
                .andExpect(jsonPath("$.data.active").value(false))
                .andExpect(jsonPath("$.data.parentId").value(category.getId()))
                .andExpect(jsonPath("$.data.slug").value("dupattas-" + tag));

        mvc.perform(asAdmin(get("/api/v1/admin/categories"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + id + ")]").exists());
        mvc.perform(asAdmin(get("/api/v1/admin/categories/" + id))).andExpect(status().isOk());

        mvc.perform(asAdmin(delete("/api/v1/admin/categories/" + id))).andExpect(status().isOk());
        mvc.perform(asAdmin(get("/api/v1/admin/categories/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void categoryCannotBeItsOwnAncestorOrDeletedWhileInUse() throws Exception {
        var parent = newCategory("Parent", null, true);
        var child = newCategory("Child", parent, true);
        Map<String, Object> cycle = new LinkedHashMap<>();
        cycle.put("name", parent.getName());
        cycle.put("parentId", child.getId());
        mvc.perform(jsonBody(put("/api/v1/admin/categories/" + parent.getId()), cycle))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_PARENT"));

        mvc.perform(asAdmin(delete("/api/v1/admin/categories/" + parent.getId())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CATEGORY_IN_USE"));

        newProduct(child, "In use " + tag, "500", "400", null);
        mvc.perform(asAdmin(delete("/api/v1/admin/categories/" + child.getId())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CATEGORY_IN_USE"));
        mvc.perform(asAdmin(delete("/api/v1/admin/categories/987654321"))).andExpect(status().isNotFound());
        mvc.perform(jsonBody(post("/api/v1/admin/categories"), Map.of("name", "x", "parentId", 987654321L)))
                .andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------------------------ sizes and colours

    @Test
    void sizeCrudAndInUseProtection() throws Exception {
        String label = ("T" + tag).substring(0, 6);
        MvcResult created = mvc.perform(jsonBody(post("/api/v1/admin/sizes"), Map.of("label", label.toLowerCase())))
                .andExpect(status().isCreated()).andReturn();
        JsonNode size = data(created);
        long id = size.get("id").asLong();
        assertThat(size.get("label").asText()).isEqualTo(label.toUpperCase());
        assertThat(size.get("sortOrder").asInt()).as("appended after the last size").isGreaterThan(80);

        mvc.perform(jsonBody(post("/api/v1/admin/sizes"), Map.of("label", label)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SIZE_EXISTS"));
        mvc.perform(jsonBody(put("/api/v1/admin/sizes/" + id), Map.of("label", label, "sortOrder", 5)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.sortOrder").value(5));
        mvc.perform(jsonBody(put("/api/v1/admin/sizes/" + id), Map.of("label", "M")))
                .andExpect(status().isConflict());
        mvc.perform(jsonBody(post("/api/v1/admin/sizes"), Map.of("label", " ")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));

        mvc.perform(asAdmin(get("/api/v1/admin/sizes"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + id + ")]").exists());

        Product p = newProduct(category, "Uses size " + tag, "500", "400", null);
        ProductVariant v = newVariant(p, "M", "Red", 1);
        v.setSize(sizeRepository.findById(id).orElseThrow());
        variantRepository.saveAndFlush(v);
        mvc.perform(asAdmin(delete("/api/v1/admin/sizes/" + id)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("SIZE_IN_USE"));

        v.setSize(sizeRepository.findByLabelIgnoreCase("M").orElseThrow());
        variantRepository.saveAndFlush(v);
        mvc.perform(asAdmin(delete("/api/v1/admin/sizes/" + id))).andExpect(status().isOk());
        mvc.perform(asAdmin(delete("/api/v1/admin/sizes/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void colorCrudValidatesHexAndProtectsInUseColors() throws Exception {
        String name = "Shade " + tag;
        MvcResult created = mvc.perform(jsonBody(post("/api/v1/admin/colors"), Map.of("name", name, "hexCode", "#a1b2c3")))
                .andExpect(status().isCreated()).andReturn();
        JsonNode color = data(created);
        long id = color.get("id").asLong();
        assertThat(color.get("hexCode").asText()).isEqualTo("#A1B2C3");

        mvc.perform(jsonBody(post("/api/v1/admin/colors"), Map.of("name", name, "hexCode", "#000000")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("COLOR_EXISTS"));
        mvc.perform(jsonBody(post("/api/v1/admin/colors"), Map.of("name", "Bad " + tag, "hexCode", "red")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(jsonBody(put("/api/v1/admin/colors/" + id), Map.of("name", name + " II", "hexCode", "#112233")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value(name + " II"));
        mvc.perform(asAdmin(get("/api/v1/admin/colors"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + id + ")]").exists());

        Product p = newProduct(category, "Uses colour " + tag, "500", "400", null);
        ProductVariant v = newVariant(p, "M", "Red", 1);
        v.setColor(colorRepository.findById(id).orElseThrow());
        variantRepository.saveAndFlush(v);
        mvc.perform(asAdmin(delete("/api/v1/admin/colors/" + id)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("COLOR_IN_USE"));
        v.setColor(colorRepository.findByNameIgnoreCase("Red").orElseThrow());
        variantRepository.saveAndFlush(v);
        mvc.perform(asAdmin(delete("/api/v1/admin/colors/" + id))).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------------------------ inventory

    @Test
    void inventoryListSearchLowStockAndAdjust() throws Exception {
        Product p = newProduct(category, "Stocked " + tag, "1000", "800", null);
        ProductVariant plenty = newVariant(p, "M", "Red", 40);
        ProductVariant low = newVariant(p, "S", "Red", 2);
        ProductVariant custom = newVariant(p, "L", "Red", 8);
        var customInv = inventoryRepository.findByVariantId(custom.getId()).orElseThrow();
        customInv.setLowStockThreshold(10);
        inventoryRepository.saveAndFlush(customInv);

        MvcResult all = mvc.perform(asAdmin(get("/api/v1/admin/inventory").param("q", p.getSkuBase().toLowerCase())))
                .andExpect(status().isOk()).andReturn();
        JsonNode items = data(all).get("items");
        assertThat(items).hasSize(3);
        assertThat(items.get(0).get("productName").asText()).isEqualTo(p.getName());

        MvcResult lowOnly = mvc.perform(asAdmin(get("/api/v1/admin/inventory")
                .param("q", p.getSkuBase()).param("lowStock", "true"))).andExpect(status().isOk()).andReturn();
        JsonNode lowItems = data(lowOnly).get("items");
        assertThat(lowItems).hasSize(2);
        for (JsonNode n : lowItems) {
            assertThat(n.get("lowStock").asBoolean()).isTrue();
            assertThat(n.get("variantId").asLong()).isIn(low.getId(), custom.getId());
        }

        MvcResult bySku = mvc.perform(asAdmin(get("/api/v1/admin/inventory").param("q", plenty.getSku())))
                .andExpect(status().isOk()).andReturn();
        assertThat(data(bySku).get("items")).hasSize(1);
        assertThat(data(bySku).get("items").get(0).get("effectiveThreshold").asInt()).isEqualTo(5);

        MvcResult lowStock = mvc.perform(asAdmin(get("/api/v1/admin/inventory/low-stock").param("size", "100")))
                .andExpect(status().isOk()).andReturn();
        boolean foundLow = false;
        boolean foundPlenty = false;
        for (JsonNode n : data(lowStock).get("items")) {
            foundLow |= n.get("variantId").asLong() == low.getId();
            foundPlenty |= n.get("variantId").asLong() == plenty.getId();
        }
        assertThat(foundLow).isTrue();
        assertThat(foundPlenty).isFalse();

        // adjust: +5 then -3, history lists both newest first
        Map<String, Object> plus = Map.of("delta", 5, "reason", "Received supplier batch");
        mvc.perform(jsonBody(patch("/api/v1/admin/inventory/" + low.getId()), plus))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.onHand").value(7))
                .andExpect(jsonPath("$.data.available").value(7))
                .andExpect(jsonPath("$.data.lowStock").value(false));
        mvc.perform(jsonBody(patch("/api/v1/admin/inventory/" + low.getId()), Map.of("delta", -3, "reason", "Damaged")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.onHand").value(4));
        mvc.perform(asAdmin(get("/api/v1/admin/inventory/" + low.getId() + "/movements")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].type").value("ADJUST"))
                .andExpect(jsonPath("$.data.items[0].quantity").value(-3))
                .andExpect(jsonPath("$.data.items[0].note").value("Damaged"))
                .andExpect(jsonPath("$.data.items[1].quantity").value(5));
        assertThat(inventoryRepository.findByVariantId(low.getId()).orElseThrow().getOnHand()).isEqualTo(4);
    }

    @Test
    void adjustValidatesReasonDeltaAndNeverGoesNegative() throws Exception {
        Product p = newProduct(category, "Guarded " + tag, "1000", "800", null);
        ProductVariant v = newVariant(p, "M", "Red", 3);
        String url = "/api/v1/admin/inventory/" + v.getId();

        mvc.perform(jsonBody(patch(url), Map.of("delta", 1)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(jsonBody(patch(url), Map.of("delta", 1, "reason", "  ")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(jsonBody(patch(url), Map.of("delta", 0, "reason", "nothing")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_DELTA"));
        mvc.perform(jsonBody(patch(url), Map.of("delta", -4, "reason", "too many")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INSUFFICIENT_STOCK"));
        mvc.perform(jsonBody(patch("/api/v1/admin/inventory/987654321"), Map.of("delta", 1, "reason", "ghost")))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("VARIANT_NOT_FOUND"));
        mvc.perform(asAdmin(get("/api/v1/admin/inventory/987654321/movements"))).andExpect(status().isNotFound());
        assertThat(inventoryRepository.findByVariantId(v.getId()).orElseThrow().getOnHand()).isEqualTo(3);

        mvc.perform(jsonBody(patch(url), Map.of("delta", -3, "reason", "sold offline")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.onHand").value(0));
    }
}
