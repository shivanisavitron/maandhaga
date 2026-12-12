package com.maandhaga.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Category;
import com.maandhaga.support.TestAuth;

/** Admin-side fixtures: a signed-in ADMIN (real JWT), a category, size/colour ids and request helpers. */
@Transactional
abstract class AbstractAdminCatalogTest extends AbstractCatalogTest {

    protected TestAuth.TestUser admin;
    protected Category category;
    protected Long sizeM;
    protected Long sizeS;
    protected Long colorRed;
    protected Long colorBlue;
    protected String tag;

    @BeforeEach
    void setUpAdmin() {
        admin = testAuth.newAdmin();
        category = newCategory("Admin Cat", null, true);
        sizeM = sizeRepository.findByLabelIgnoreCase("M").orElseThrow().getId();
        sizeS = sizeRepository.findByLabelIgnoreCase("S").orElseThrow().getId();
        colorRed = colorRepository.findByNameIgnoreCase("Red").orElseThrow().getId();
        colorBlue = colorRepository.findByNameIgnoreCase("Blue").orElseThrow().getId();
        tag = random();
    }

    protected MockHttpServletRequestBuilder asAdmin(MockHttpServletRequestBuilder b) {
        return b.header("Authorization", admin.bearer());
    }

    protected MockHttpServletRequestBuilder jsonBody(MockHttpServletRequestBuilder b, Object body) throws Exception {
        return asAdmin(b).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
    }

    protected Map<String, Object> variant(Long size, Long color, int stock) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("sizeId", size);
        v.put("colorId", color);
        v.put("initialStock", stock);
        return v;
    }

    protected Map<String, Object> productBody(String name, String mrp, String sale,
            List<Map<String, Object>> variants) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("name", name);
        b.put("categoryId", category.getId());
        b.put("mrp", mrp);
        b.put("salePrice", sale);
        b.put("description", "Description of " + name);
        b.put("fabric", "Cotton");
        b.put("careInstructions", "Hand wash");
        if (variants != null) {
            b.put("variants", variants);
        }
        return b;
    }

    protected JsonNode createProduct(Map<String, Object> body) throws Exception {
        MvcResult r = mvc.perform(jsonBody(post("/api/v1/admin/products"), body))
                .andExpect(status().isCreated()).andReturn();
        return data(r);
    }

    protected JsonNode createSimpleProduct() throws Exception {
        return createProduct(productBody("Simple " + tag, "1000", "800", List.of(variant(sizeM, colorRed, 10))));
    }
}
