package com.maandhaga.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

class AdminUserIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TestAuth testAuth;
    @Autowired UserRepository users;

    private String content(Object o) throws Exception {
        return json.writeValueAsString(o);
    }

    @Test
    void onlySuperAdminMayUseTheEndpoints() throws Exception {
        TestAuth.TestUser customer = testAuth.newCustomer();
        TestAuth.TestUser admin = testAuth.newAdmin();
        for (String auth : new String[] { customer.bearer(), admin.bearer() }) {
            mvc.perform(get("/api/v1/admin/users").header("Authorization", auth)).andExpect(status().isForbidden());
            mvc.perform(patch("/api/v1/admin/users/" + customer.id() + "/status").header("Authorization", auth)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"BLOCKED\"}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
    }

    @Test
    void listSearchAndFilter() throws Exception {
        String superAdmin = testAuth.newSuperAdmin().bearer();
        TestAuth.TestUser customer = testAuth.newCustomer();
        TestAuth.TestUser admin = testAuth.newAdmin();

        mvc.perform(get("/api/v1/admin/users").param("q", customer.email().toUpperCase()).header("Authorization", superAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalItems").value(1))
                .andExpect(jsonPath("$.data.items[0].email").value(customer.email()))
                .andExpect(jsonPath("$.data.items[0].roles[0]").value("CUSTOMER"))
                .andExpect(jsonPath("$.data.items[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist());

        mvc.perform(get("/api/v1/admin/users").param("q", admin.email()).param("role", "ADMIN")
                        .header("Authorization", superAdmin))
                .andExpect(jsonPath("$.data.totalItems").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(admin.id()));
        mvc.perform(get("/api/v1/admin/users").param("q", admin.email()).param("role", "CUSTOMER")
                        .header("Authorization", superAdmin))
                .andExpect(jsonPath("$.data.totalItems").value(0));

        mvc.perform(get("/api/v1/admin/users").param("size", "2").header("Authorization", superAdmin))
                .andExpect(jsonPath("$.data.size").value(2))
                .andExpect(jsonPath("$.data.totalItems", greaterThanOrEqualTo(3)));
        mvc.perform(get("/api/v1/admin/users/" + customer.id()).header("Authorization", superAdmin))
                .andExpect(jsonPath("$.data.id").value(customer.id()));
        mvc.perform(get("/api/v1/admin/users/987654321").header("Authorization", superAdmin))
                .andExpect(status().isNotFound());
    }

    @Test
    void createAdminUserThenThatAdminCanLoginAndUseAdminPaths() throws Exception {
        String superAdmin = testAuth.newSuperAdmin().bearer();
        String email = "new-admin-" + UUID.randomUUID().toString().substring(0, 10) + "@maandhaga.test";

        mvc.perform(post("/api/v1/admin/users").header("Authorization", superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("name", "Ops Admin", "email", email, "password", "Adm1nPassw0rd"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.roles[0]").value("ADMIN"))
                .andExpect(jsonPath("$.data.email").value(email));

        // duplicate
        mvc.perform(post("/api/v1/admin/users").header("Authorization", superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("name", "Ops Admin", "email", email, "password", "Adm1nPassw0rd"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("EMAIL_ALREADY_REGISTERED"));
        // weak password
        mvc.perform(post("/api/v1/admin/users").header("Authorization", superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("name", "X", "email", "x" + email, "password", "weak"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("password")));

        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("email", email, "password", "Adm1nPassw0rd"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.roles[0]").value("ADMIN"))
                .andReturn();
        String access = json.readTree(login.getResponse().getContentAsString()).path("data").path("accessToken").asText();
        assertThat(mvc.perform(get("/api/v1/admin/products").header("Authorization", TestAuth.bearer(access)))
                .andReturn().getResponse().getStatus()).isNotIn(401, 403);
        mvc.perform(get("/api/v1/admin/users").header("Authorization", TestAuth.bearer(access)))
                .andExpect(status().isForbidden());
    }

    @Test
    void changeRoleTakesEffectImmediately() throws Exception {
        TestAuth.TestUser actor = testAuth.newSuperAdmin();
        TestAuth.TestUser target = testAuth.newCustomer();

        mvc.perform(get("/api/v1/admin/products").header("Authorization", target.bearer())).andExpect(status().isForbidden());
        mvc.perform(patch("/api/v1/admin/users/" + target.id() + "/role").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roles[0]").value("ADMIN"));
        // same (old, CUSTOMER) token: roles are read from the database
        assertThat(mvc.perform(get("/api/v1/admin/products").header("Authorization", target.bearer()))
                .andReturn().getResponse().getStatus()).isNotIn(401, 403);

        mvc.perform(patch("/api/v1/admin/users/" + target.id() + "/role").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"nonsense\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/v1/admin/users/" + target.id() + "/role").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void blockingRevokesSessionsAndUnblockingRestoresAccess() throws Exception {
        TestAuth.TestUser actor = testAuth.newSuperAdmin();
        TestAuth.TestUser target = testAuth.newCustomer();

        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("email", target.email(), "password", TestAuth.PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        var cookie = login.getResponse().getCookie("md_refresh");

        mvc.perform(patch("/api/v1/admin/users/" + target.id() + "/status").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"BLOCKED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("BLOCKED"));
        assertThat(users.findById(target.id()).orElseThrow().getStatus()).isEqualTo(UserStatus.BLOCKED);

        mvc.perform(get("/api/v1/me").header("Authorization", target.bearer())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/refresh").cookie(cookie)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("email", target.email(), "password", TestAuth.PASSWORD))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_BLOCKED"));

        mvc.perform(patch("/api/v1/admin/users/" + target.id() + "/status").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"ACTIVE\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/me").header("Authorization", target.bearer())).andExpect(status().isOk());
    }

    @Test
    void adminResetsAPasswordAndTheOldOneStopsWorking() throws Exception {
        TestAuth.TestUser actor = testAuth.newSuperAdmin();
        TestAuth.TestUser target = testAuth.newCustomer();

        mvc.perform(post("/api/v1/admin/users/" + target.id() + "/reset-password").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"weak\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/admin/users/" + target.id() + "/reset-password").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"Fresh1Passw0rd\"}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("email", target.email(), "password", TestAuth.PASSWORD))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(content(Map.of("email", target.email(), "password", "Fresh1Passw0rd"))))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/admin/users/987654321/reset-password").header("Authorization", actor.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"Fresh1Passw0rd\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void superAdminCannotLockThemselvesOut() throws Exception {
        TestAuth.TestUser self = testAuth.newSuperAdmin();
        mvc.perform(patch("/api/v1/admin/users/" + self.id() + "/role").header("Authorization", self.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"CUSTOMER\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANNOT_MODIFY_OWN_ACCOUNT"));
        mvc.perform(patch("/api/v1/admin/users/" + self.id() + "/status").header("Authorization", self.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"BLOCKED\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANNOT_MODIFY_OWN_ACCOUNT"));
    }
}
