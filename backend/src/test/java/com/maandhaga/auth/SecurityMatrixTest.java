package com.maandhaga.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.maandhaga.security.JwtProperties;
import com.maandhaga.security.JwtService;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

/**
 * Security decides before dispatch, so these paths do not need a controller: "allowed" means the answer is
 * neither 401 nor 403 (typically 404 until the owning task adds the controller, or the real response).
 */
class SecurityMatrixTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired TestAuth testAuth;
    @Autowired JwtService jwtService;
    @Autowired JwtProperties jwtProperties;
    @Autowired RoleHierarchy roleHierarchy;

    private int statusOf(MockHttpServletRequestBuilder req) throws Exception {
        return mvc.perform(req).andReturn().getResponse().getStatus();
    }

    private void assertAllowed(MockHttpServletRequestBuilder req) throws Exception {
        var request = mvc.perform(req).andReturn();
        assertThat(request.getResponse().getStatus())
                .as(request.getRequest().getMethod() + " " + request.getRequest().getRequestURI())
                .isNotIn(401, 403);
    }

    // ------------------------------------------------------------------ public

    @Test
    void publicPathsAreOpenToAnonymousCallers() throws Exception {
        String[] gets = { "/actuator/health", "/actuator/info", "/v3/api-docs", "/swagger-ui/index.html",
                "/media/does-not-exist.png", "/placeholders/logo.svg",
                "/api/v1/categories", "/api/v1/categories/kurtis", "/api/v1/products", "/api/v1/products/some-slug",
                "/api/v1/products/some-slug/related", "/api/v1/products/1/reviews", "/api/v1/products/suggest",
                "/api/v1/home", "/api/v1/site/config", "/api/v1/pages/about" };
        for (String path : gets) {
            assertAllowed(get(path));
        }
        assertAllowed(post("/api/v1/newsletter/subscribe").contentType(MediaType.APPLICATION_JSON).content("{}"));
        assertAllowed(post("/api/v1/payments/webhook/razorpay").contentType(MediaType.APPLICATION_JSON).content("{}"));
        for (String p : new String[] { "register", "login", "logout", "forgot-password", "reset-password" }) {
            assertAllowed(post("/api/v1/auth/" + p).contentType(MediaType.APPLICATION_JSON).content("{}"));
        }
        // refresh without a cookie is a business 401 (INVALID_REFRESH_TOKEN), not the security entry point
        mvc.perform(post("/api/v1/auth/refresh")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("INVALID_REFRESH_TOKEN"));
    }

    @Test
    void placeholderAssetsAreServedWithoutAuthentication() throws Exception {
        mvc.perform(get("/placeholders/logo.svg")).andExpect(status().isOk());
    }

    @Test
    void publicReadsDoNotOpenWritesOrOtherPaths() throws Exception {
        assertThat(statusOf(post("/api/v1/products").contentType(MediaType.APPLICATION_JSON).content("{}"))).isEqualTo(401);
        assertThat(statusOf(post("/api/v1/products/1/reviews").contentType(MediaType.APPLICATION_JSON).content("{}")))
                .isEqualTo(401);
        assertThat(statusOf(put("/api/v1/categories/1").contentType(MediaType.APPLICATION_JSON).content("{}")))
                .isEqualTo(401);
        assertThat(statusOf(get("/api/v1/auth/login"))).isEqualTo(401); // only POST is public
        assertThat(statusOf(get("/api/v1/orders"))).isEqualTo(401);
        assertThat(statusOf(get("/api/v1/cart"))).isEqualTo(401);
        assertThat(statusOf(get("/actuator/env"))).isEqualTo(401);
    }

    // ------------------------------------------------------------------ anonymous / customer / admin / super admin

    @Test
    void anonymousGets401EnvelopeOnProtectedPaths() throws Exception {
        for (String path : new String[] { "/api/v1/me", "/api/v1/orders", "/api/v1/cart", "/api/v1/admin/products",
                "/api/v1/admin/settings", "/api/v1/admin/users", "/api/v1/admin/cms/banners", "/api/v1/unknown" }) {
            mvc.perform(get(path))
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("application/json")))
                    .andExpect(jsonPath("$.success").value(false))
                    .andExpect(jsonPath("$.data").doesNotExist())
                    .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"))
                    .andExpect(jsonPath("$.timestamp").isNotEmpty());
        }
    }

    @Test
    void customerIsForbiddenOnEveryAdminPath() throws Exception {
        String customer = testAuth.customerToken();
        for (String path : new String[] { "/api/v1/admin/products", "/api/v1/admin/orders", "/api/v1/admin/dashboard/summary",
                "/api/v1/admin/settings", "/api/v1/admin/cms/banners", "/api/v1/admin/users" }) {
            mvc.perform(get(path).header("Authorization", TestAuth.bearer(customer)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false))
                    .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        }
        for (var req : new MockHttpServletRequestBuilder[] {
                post("/api/v1/admin/products"), put("/api/v1/admin/products/1"), delete("/api/v1/admin/products/1"),
                patch("/api/v1/admin/orders/1/status") }) {
            assertThat(statusOf(req.header("Authorization", TestAuth.bearer(customer))
                    .contentType(MediaType.APPLICATION_JSON).content("{}"))).isEqualTo(403);
        }
        // customer endpoints are fine
        assertAllowed(get("/api/v1/orders").header("Authorization", TestAuth.bearer(customer)));
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(customer))).andExpect(status().isOk());
    }

    @Test
    void adminReachesAdminPathsButNotSuperAdminOnes() throws Exception {
        String admin = TestAuth.bearer(testAuth.adminToken());
        assertAllowed(get("/api/v1/admin/products").header("Authorization", admin));
        assertAllowed(get("/api/v1/admin/orders").header("Authorization", admin));
        assertAllowed(get("/api/v1/admin/dashboard/summary").header("Authorization", admin));
        assertAllowed(get("/api/v1/orders").header("Authorization", admin)); // inherits CUSTOMER
        mvc.perform(get("/api/v1/me").header("Authorization", admin)).andExpect(status().isOk());

        for (String path : new String[] { "/api/v1/admin/settings", "/api/v1/admin/settings/shipping",
                "/api/v1/admin/cms/banners", "/api/v1/admin/cms/theme", "/api/v1/admin/users" }) {
            mvc.perform(get(path).header("Authorization", admin))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        }
        assertThat(statusOf(put("/api/v1/admin/settings").header("Authorization", admin)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))).isEqualTo(403);
    }

    @Test
    void superAdminReachesEverything() throws Exception {
        String superAdmin = TestAuth.bearer(testAuth.superAdminToken());
        for (String path : new String[] { "/api/v1/admin/products", "/api/v1/admin/settings",
                "/api/v1/admin/settings/shipping", "/api/v1/admin/cms/banners", "/api/v1/admin/cms/theme",
                "/api/v1/admin/users", "/api/v1/orders", "/api/v1/me" }) {
            assertAllowed(get(path).header("Authorization", superAdmin));
        }
    }

    // ------------------------------------------------------------------ token handling

    @Test
    void badTokensAreAnonymousSoProtectedPathsAnswer401AndPublicOnesStayOpen() throws Exception {
        String valid = testAuth.customerToken();
        String tampered = valid.substring(0, valid.length() - 3) + (valid.endsWith("AAA") ? "BBB" : "AAA");
        for (String token : new String[] { tampered, "garbage", "" }) {
            mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
            assertAllowed(get("/api/v1/categories").header("Authorization", "Bearer " + token));
        }
        mvc.perform(get("/api/v1/me").header("Authorization", "Basic abc")).andExpect(status().isUnauthorized());
    }

    @Test
    void expiredTokenIsRejected() throws Exception {
        // same secret as the application, but a clock two hours in the past: valid signature, expired token
        JwtService past = new JwtService(jwtProperties, Clock.offset(Clock.systemUTC(), Duration.ofHours(-2)));
        TestAuth.TestUser user = testAuth.newCustomer();
        String expired = past.generateAccessToken(user.id(), user.email(), Set.of("CUSTOMER"));
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(expired)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenForADeletedUserIsRejected() throws Exception {
        String token = jwtService.generateAccessToken(987654321L, "ghost@maandhaga.test", Set.of("SUPER_ADMIN"));
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(token))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/settings").header("Authorization", TestAuth.bearer(token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rolesComeFromTheDatabaseNotFromTheToken() throws Exception {
        // a customer whose token claims SUPER_ADMIN is still only a customer
        TestAuth.TestUser customer = testAuth.newCustomer();
        String forged = jwtService.generateAccessToken(customer.id(), customer.email(), Set.of("SUPER_ADMIN"));
        mvc.perform(get("/api/v1/admin/users").header("Authorization", TestAuth.bearer(forged)))
                .andExpect(status().isForbidden());
    }

    @Test
    void roleHierarchyIsSuperAdminOverAdminOverCustomer() {
        Set<String> reachable = new java.util.HashSet<>();
        for (GrantedAuthority a : roleHierarchy.getReachableGrantedAuthorities(
                Set.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")))) {
            reachable.add(a.getAuthority());
        }
        assertThat(reachable).containsExactlyInAnyOrder("ROLE_SUPER_ADMIN", "ROLE_ADMIN", "ROLE_CUSTOMER");
        reachable.clear();
        for (GrantedAuthority a : roleHierarchy.getReachableGrantedAuthorities(
                Set.of(new SimpleGrantedAuthority("ROLE_ADMIN")))) {
            reachable.add(a.getAuthority());
        }
        assertThat(reachable).containsExactlyInAnyOrder("ROLE_ADMIN", "ROLE_CUSTOMER");
    }

    // ------------------------------------------------------------------ CORS

    @Test
    void corsPreflightIsAnsweredForAllowedOriginsOnly() throws Exception {
        mvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "http://localhost:5175")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5175"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andExpect(header().string("Access-Control-Allow-Methods", org.hamcrest.Matchers.containsString("POST")));

        // preflight on a protected path needs no token either
        mvc.perform(options("/api/v1/admin/products")
                        .header("Origin", "http://localhost:5174")
                        .header("Access-Control-Request-Method", "PATCH"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5174"));

        mvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void actualCrossOriginRequestGetsCorsHeaders() throws Exception {
        mvc.perform(get("/api/v1/categories").header("Origin", "http://localhost:5175"))
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5175"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }
}
