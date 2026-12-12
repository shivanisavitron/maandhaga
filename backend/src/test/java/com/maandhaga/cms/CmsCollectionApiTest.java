package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.util.MoneyUtil;

class CmsCollectionApiTest extends AbstractCmsApiTest {

    private static final String BASE = "/api/v1/admin/cms/collections";

    @Autowired CategoryRepository categoryRepository;
    @Autowired ProductRepository productRepository;
    @Autowired CollectionProductRepository memberRepository;

    private Category category;

    private Product product(String name) {
        if (category == null) {
            category = new Category();
            category.setName("Cms Cat " + random());
            category.setSlug("cms-cat-" + random());
            category.setActive(true);
            category = categoryRepository.save(category);
        }
        Product p = new Product();
        p.setName(name);
        p.setSlug("cms-p-" + random());
        p.setSkuBase("CMS-" + random().toUpperCase());
        p.setCategory(category);
        p.setMrp(MoneyUtil.of(1000));
        p.setSalePrice(MoneyUtil.of(800));
        p.setDiscountPct(BigDecimal.valueOf(20));
        p.setStatus(ProductStatus.ACTIVE);
        return productRepository.save(p);
    }

    private JsonNode create(String name, String slug) throws Exception {
        Map<String, Object> body = map("name", name, "description", "Curated", "imageUrl",
                "/placeholders/collection-1.svg");
        if (slug != null) {
            body.put("slug", slug);
        }
        return data(mvc.perform(superJson(post(BASE), body)).andExpect(status().isCreated()).andReturn());
    }

    @Test
    void createReadUpdateDeleteWithSlugRules() throws Exception {
        String tag = random();
        JsonNode c = create("Wedding Guest " + tag, null);
        long id = c.get("id").asLong();
        assertThat(c.get("slug").asText()).isEqualTo("wedding-guest-" + tag);
        assertThat(c.get("productCount").asInt()).isZero();
        assertThat(c.get("active").asBoolean()).isTrue();

        // a second collection with the same name gets a numbered slug; an explicit duplicate is a 409
        JsonNode twin = create("Wedding Guest " + tag, null);
        assertThat(twin.get("slug").asText()).isEqualTo("wedding-guest-" + tag + "-2");
        JsonNode conflict = body(mvc.perform(superJson(post(BASE), map("name", "Other " + tag, "slug",
                "wedding-guest-" + tag))).andExpect(status().isConflict()).andReturn());
        assertThat(conflict.at("/error/code").asText()).isEqualTo("SLUG_TAKEN");

        JsonNode updated = data(mvc.perform(superJson(put(BASE + "/" + id), map("name", "Renamed " + tag,
                "slug", "renamed-" + tag, "description", "New", "active", false, "sortOrder", 5)))
                .andExpect(status().isOk()).andReturn());
        assertThat(updated.get("name").asText()).isEqualTo("Renamed " + tag);
        assertThat(updated.get("slug").asText()).isEqualTo("renamed-" + tag);
        assertThat(updated.get("active").asBoolean()).isFalse();
        // blank slug keeps the current one
        JsonNode kept = data(mvc.perform(superJson(put(BASE + "/" + id), map("name", "Renamed again " + tag)))
                .andExpect(status().isOk()).andReturn());
        assertThat(kept.get("slug").asText()).isEqualTo("renamed-" + tag);
        // clashing slug on update
        mvc.perform(superJson(put(BASE + "/" + id), map("name", "x", "slug", twin.get("slug").asText())))
                .andExpect(status().isConflict());
        // invalid slug format
        mvc.perform(superJson(post(BASE), map("name", "Bad slug", "slug", "Not A Slug!")))
                .andExpect(status().isBadRequest());

        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        mvc.perform(asSuper(get(BASE + "/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void productMembershipIsReplacedAndOrdered() throws Exception {
        JsonNode c = create("Members " + random(), null);
        long id = c.get("id").asLong();
        Product a = product("Alpha");
        Product b = product("Beta");
        Product d = product("Gamma");

        JsonNode members = data(mvc.perform(superJson(put(BASE + "/" + id + "/products"),
                map("productIds", List.of(d.getId(), a.getId(), b.getId())))).andExpect(status().isOk()).andReturn());
        List<Long> order = new ArrayList<>();
        members.forEach(m -> order.add(m.get("productId").asLong()));
        assertThat(order).containsExactly(d.getId(), a.getId(), b.getId());
        assertThat(members.get(0).get("name").asText()).isEqualTo("Gamma");
        assertThat(members.get(0).get("status").asText()).isEqualTo("ACTIVE");
        assertThat(data(mvc.perform(asSuper(get(BASE + "/" + id))).andReturn()).get("productCount").asInt())
                .isEqualTo(3);

        // replace: drop one, reorder the rest
        JsonNode second = data(mvc.perform(superJson(put(BASE + "/" + id + "/products"),
                map("productIds", List.of(b.getId(), d.getId())))).andExpect(status().isOk()).andReturn());
        List<Long> order2 = new ArrayList<>();
        second.forEach(m -> order2.add(m.get("productId").asLong()));
        assertThat(order2).containsExactly(b.getId(), d.getId());
        assertThat(data(mvc.perform(asSuper(get(BASE + "/" + id + "/products"))).andReturn()).size()).isEqualTo(2);

        // unknown product: 404 and the membership is untouched
        mvc.perform(superJson(put(BASE + "/" + id + "/products"), map("productIds", List.of(a.getId(), 999999999L))))
                .andExpect(status().isNotFound());
        assertThat(memberRepository.countByCollectionId(id)).isEqualTo(2);
        // duplicates rejected
        mvc.perform(superJson(put(BASE + "/" + id + "/products"), map("productIds", List.of(a.getId(), a.getId()))))
                .andExpect(status().isBadRequest());
        // empty list clears
        assertThat(data(mvc.perform(superJson(put(BASE + "/" + id + "/products"), map("productIds", List.of())))
                .andExpect(status().isOk()).andReturn()).size()).isZero();
        // unknown collection
        mvc.perform(superJson(put(BASE + "/999999999/products"), map("productIds", List.of())))
                .andExpect(status().isNotFound());
    }

    @Test
    void deletingACollectionRemovesItsMemberships() throws Exception {
        JsonNode c = create("Doomed " + random(), null);
        long id = c.get("id").asLong();
        Product a = product("Delta");
        mvc.perform(superJson(put(BASE + "/" + id + "/products"), map("productIds", List.of(a.getId()))))
                .andExpect(status().isOk());
        mvc.perform(asSuper(delete(BASE + "/" + id))).andExpect(status().isOk());
        assertThat(memberRepository.countByCollectionId(id)).isZero();
        assertThat(productRepository.existsById(a.getId())).isTrue();
    }

    @Test
    void activeCollectionsWithProductsShowOnTheHomePage() throws Exception {
        String name = "Home Coll " + random();
        JsonNode c = create(name, null);
        Product a = product("Epsilon");
        mvc.perform(superJson(put(BASE + "/" + c.get("id").asLong() + "/products"),
                map("productIds", List.of(a.getId())))).andExpect(status().isOk());
        JsonNode sections = data(mvc.perform(asSuper(get("/api/v1/admin/cms/sections"))).andReturn());
        for (JsonNode s : sections) {
            if ("collections".equals(s.get("sectionKey").asText())) {
                mvc.perform(superJson(put("/api/v1/admin/cms/sections/" + s.get("id").asLong()),
                        map("title", "C", "visible", true, "config", map("limit", 24)))).andExpect(status().isOk());
            }
        }
        String home = mvc.perform(get("/api/v1/home")).andReturn().getResponse().getContentAsString();
        assertThat(home).contains(name).contains("Epsilon");
    }

    @Test
    void reorderPersistsAndRequiresEveryId() throws Exception {
        create("O1 " + random(), null);
        create("O2 " + random(), null);
        List<Long> ids = new ArrayList<>();
        data(mvc.perform(asSuper(get(BASE))).andReturn()).forEach(n -> ids.add(n.get("id").asLong()));
        List<Long> reversed = new ArrayList<>(ids);
        Collections.reverse(reversed);
        JsonNode result = data(mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed)))
                .andExpect(status().isOk()).andReturn());
        List<Long> after = new ArrayList<>();
        result.forEach(n -> after.add(n.get("id").asLong()));
        assertThat(after).isEqualTo(reversed);
        mvc.perform(superJson(put(BASE + "/reorder"), map("ids", reversed.subList(1, reversed.size()))))
                .andExpect(status().isBadRequest());
    }
}
