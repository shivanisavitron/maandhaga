package com.maandhaga.adminops;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.maandhaga.support.TestAuth;

/** Customer 403, anonymous 401, ADMIN and SUPER_ADMIN allowed, for every admin-ops endpoint. */
class AdminOpsSecurityTest extends AbstractAdminOpsTest {

    private List<MockHttpServletRequestBuilder> endpoints(long someId) {
        return List.of(
                get("/api/v1/admin/dashboard/summary"),
                get("/api/v1/admin/dashboard/sales"),
                get("/api/v1/admin/dashboard/recent-orders"),
                get("/api/v1/admin/customers"),
                get("/api/v1/admin/customers/" + someId),
                get("/api/v1/admin/customers/" + someId + "/orders"),
                patch("/api/v1/admin/customers/" + someId + "/status").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"BLOCKED\"}"),
                get("/api/v1/admin/reviews"),
                patch("/api/v1/admin/reviews/1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"APPROVED\"}"),
                delete("/api/v1/admin/reviews/1"),
                get("/api/v1/admin/newsletter"),
                get("/api/v1/admin/newsletter/export"));
    }

    @Test
    void customersAreForbiddenEverywhere() throws Exception {
        TestAuth.TestUser customer = testAuth.newCustomer();
        for (MockHttpServletRequestBuilder b : endpoints(customer.id())) {
            mvc.perform(b.header("Authorization", customer.bearer()))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false));
        }
        // and nothing was changed by the forbidden PATCH
        org.assertj.core.api.Assertions.assertThat(userRepository.findById(customer.id()).orElseThrow().getStatus())
                .isEqualTo(com.maandhaga.entity.enums.UserStatus.ACTIVE);
    }

    @Test
    void anonymousCallersGet401Everywhere() throws Exception {
        for (MockHttpServletRequestBuilder b : endpoints(1)) {
            mvc.perform(b).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void adminAndSuperAdminMayRead() throws Exception {
        TestAuth.TestUser superAdmin = testAuth.newSuperAdmin();
        List<String> reads = List.of("/api/v1/admin/dashboard/summary", "/api/v1/admin/dashboard/sales",
                "/api/v1/admin/dashboard/recent-orders", "/api/v1/admin/customers", "/api/v1/admin/reviews",
                "/api/v1/admin/newsletter", "/api/v1/admin/newsletter/export");
        for (String path : reads) {
            mvc.perform(get(path).header("Authorization", admin.bearer())).andExpect(status().isOk());
            mvc.perform(get(path).header("Authorization", superAdmin.bearer())).andExpect(status().isOk());
        }
    }
}
