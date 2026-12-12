package com.maandhaga.cms;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;

/** Settings and CMS editors are SUPER_ADMIN only: anonymous 401, CUSTOMER 403, ADMIN 403, SUPER_ADMIN 200. */
class CmsSecurityTest extends AbstractCmsApiTest {

    private static final String[] READ_PATHS = {"/api/v1/admin/settings", "/api/v1/admin/cms/theme",
            "/api/v1/admin/cms/banners", "/api/v1/admin/cms/sections", "/api/v1/admin/cms/collections",
            "/api/v1/admin/cms/testimonials", "/api/v1/admin/cms/pages", "/api/v1/admin/cms/menus"};

    @Test
    void anonymousGets401OnEveryAdminEndpoint() throws Exception {
        for (String path : READ_PATHS) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        mvc.perform(put("/api/v1/admin/settings").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void customerAndAdminGet403OnEveryAdminEndpoint() throws Exception {
        String customer = testAuth.customerToken();
        String admin = testAuth.adminToken();
        for (String path : READ_PATHS) {
            mvc.perform(asToken(get(path), customer)).andExpect(status().isForbidden());
            mvc.perform(asToken(get(path), admin)).andExpect(status().isForbidden());
        }
        String body = "{\"values\":{\"cod.fee\":10}}";
        mvc.perform(asToken(put("/api/v1/admin/settings"), admin).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(asToken(post("/api/v1/admin/cms/banners"), admin).contentType(MediaType.APPLICATION_JSON)
                .content("{}")).andExpect(status().isForbidden());
        mvc.perform(asToken(delete("/api/v1/admin/cms/pages/1"), admin)).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/admin/settings", "/api/v1/admin/cms/theme", "/api/v1/admin/cms/banners",
            "/api/v1/admin/cms/sections", "/api/v1/admin/cms/collections", "/api/v1/admin/cms/testimonials",
            "/api/v1/admin/cms/pages", "/api/v1/admin/cms/menus"})
    void superAdminGets200(String path) throws Exception {
        mvc.perform(asSuper(get(path))).andExpect(status().isOk());
    }

    @Test
    void settingsPutAsSuperAdminIsAllowedAndAdminDoesNotChangeAnything() throws Exception {
        String admin = testAuth.adminToken();
        mvc.perform(asToken(put("/api/v1/admin/settings"), admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"values\":{\"cod.fee\":77}}")).andExpect(status().isForbidden());
        mvc.perform(superJson(put("/api/v1/admin/settings"), map("values", map("cod.fee", 77))))
                .andExpect(status().isOk());
    }

    @Test
    void publicEndpointsNeedNoLogin() throws Exception {
        mvc.perform(get("/api/v1/site/config")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/pages/about")).andExpect(status().isOk());
    }
}
