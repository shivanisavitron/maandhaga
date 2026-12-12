package com.maandhaga.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.entity.PasswordResetToken;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.PasswordResetTokenRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.TokenHasher;
import com.maandhaga.service.AuthService;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

import jakarta.servlet.http.Cookie;

class AuthFlowIntegrationTest extends AbstractIntegrationTest {

    private static final String COOKIE = "md_refresh";
    private static final String PASSWORD = "Sup3rSecret";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired RefreshTokenRepository refreshTokens;
    @Autowired PasswordResetTokenRepository resetTokens;
    @Autowired AuthService authService;
    @Autowired TestAuth testAuth;
    @Autowired org.springframework.data.domain.AuditorAware<Long> auditorAware;

    // ------------------------------------------------------------------ helpers

    private static String uniqueEmail() {
        return "flow-" + UUID.randomUUID().toString().substring(0, 12) + "@maandhaga.test";
    }

    private static RequestPostProcessor fromIp(String ip) {
        return request -> {
            request.setRemoteAddr(ip);
            return request;
        };
    }

    private MvcResult postJson(String path, Object body, Cookie... cookies) throws Exception {
        var req = post(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        if (cookies.length > 0) {
            req.cookie(cookies);
        }
        return mvc.perform(req).andReturn();
    }

    private MvcResult register(String email) throws Exception {
        return postJson("/api/v1/auth/register",
                Map.of("name", "Asha Verma", "email", email, "phone", "9876543210", "password", PASSWORD));
    }

    private JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    private Cookie refreshCookie(MvcResult r) {
        return r.getResponse().getCookie(COOKIE);
    }

    private String errorCode(MvcResult r) throws Exception {
        return body(r).path("error").path("code").asText();
    }

    // ------------------------------------------------------------------ full flow

    @Test
    void registerLoginMeRefreshRotationReuseDetectionAndLogout() throws Exception {
        String email = uniqueEmail();

        // register -> 201, CUSTOMER, cookie
        MvcResult reg = register(email);
        assertThat(reg.getResponse().getStatus()).isEqualTo(201);
        JsonNode regData = body(reg).path("data");
        assertThat(regData.path("tokenType").asText()).isEqualTo("Bearer");
        assertThat(regData.path("expiresIn").asLong()).isEqualTo(900);
        assertThat(regData.path("user").path("email").asText()).isEqualTo(email);
        assertThat(regData.path("user").path("roles")).hasSize(1);
        assertThat(regData.path("user").path("roles").get(0).asText()).isEqualTo("CUSTOMER");
        assertThat(regData.path("user").path("phone").asText()).isEqualTo("9876543210");
        assertThat(regData.has("refreshToken")).isFalse();
        assertThat(reg.getResponse().getContentAsString()).doesNotContain("passwordHash", "password_hash");

        // cookie attributes
        String setCookie = reg.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains(COOKIE + "=").contains("HttpOnly").contains("Path=/api/v1/auth")
                .contains("SameSite=Lax").contains("Max-Age=604800");

        // refresh token is stored hashed, never raw
        String rawFirst = refreshCookie(reg).getValue();
        assertThat(refreshTokens.findByTokenHash(rawFirst)).isEmpty();
        assertThat(refreshTokens.findByTokenHash(TokenHasher.sha256(rawFirst))).isPresent();

        // duplicate e-mail (different case) -> 409
        MvcResult dup = register(email.toUpperCase());
        assertThat(dup.getResponse().getStatus()).isEqualTo(409);
        assertThat(errorCode(dup)).isEqualTo("EMAIL_ALREADY_REGISTERED");

        // login
        MvcResult login = postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD));
        assertThat(login.getResponse().getStatus()).isEqualTo(200);
        String access = body(login).path("data").path("accessToken").asText();
        assertThat(access).isNotBlank();
        Cookie loginCookie = refreshCookie(login);
        assertThat(loginCookie).isNotNull();

        // /me with the access token
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(access)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.email").value(email))
                .andExpect(jsonPath("$.data.name").value("Asha Verma"))
                .andExpect(jsonPath("$.data.roles[0]").value("CUSTOMER"));
        assertThat(users.findByEmailIgnoreCase(email).orElseThrow().getLastLoginAt()).isNotNull();

        // refresh: new access token + rotated cookie
        MvcResult refreshed = postJson("/api/v1/auth/refresh", Map.of(), loginCookie);
        assertThat(refreshed.getResponse().getStatus()).isEqualTo(200);
        Cookie rotated = refreshCookie(refreshed);
        assertThat(rotated.getValue()).isNotEqualTo(loginCookie.getValue());
        String newAccess = body(refreshed).path("data").path("accessToken").asText();
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(newAccess)))
                .andExpect(status().isOk());

        // reuse of the already rotated token -> 401 and the whole family is revoked
        MvcResult reuse = postJson("/api/v1/auth/refresh", Map.of(), loginCookie);
        assertThat(reuse.getResponse().getStatus()).isEqualTo(401);
        assertThat(errorCode(reuse)).isEqualTo("REFRESH_TOKEN_REUSED");
        assertThat(reuse.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");

        // ... so even the newest (legitimate) token of that family is dead now
        MvcResult afterReuse = postJson("/api/v1/auth/refresh", Map.of(), rotated);
        assertThat(afterReuse.getResponse().getStatus()).isEqualTo(401);
        assertThat(errorCode(afterReuse)).isEqualTo("INVALID_REFRESH_TOKEN");

        // the registration session (a different family) is unaffected; logout revokes it
        MvcResult regRefresh = postJson("/api/v1/auth/refresh", Map.of(), refreshCookie(reg));
        assertThat(regRefresh.getResponse().getStatus()).isEqualTo(200);
        Cookie current = refreshCookie(regRefresh);
        MvcResult logout = postJson("/api/v1/auth/logout", Map.of(), current);
        assertThat(logout.getResponse().getStatus()).isEqualTo(200);
        assertThat(logout.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");
        MvcResult afterLogout = postJson("/api/v1/auth/refresh", Map.of(), current);
        assertThat(afterLogout.getResponse().getStatus()).isEqualTo(401);
        assertThat(errorCode(afterLogout)).isEqualTo("INVALID_REFRESH_TOKEN");

        // logout without a cookie is still fine
        assertThat(postJson("/api/v1/auth/logout", Map.of()).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void refreshWithoutOrWithGarbageCookieIs401() throws Exception {
        MvcResult none = postJson("/api/v1/auth/refresh", Map.of());
        assertThat(none.getResponse().getStatus()).isEqualTo(401);
        assertThat(errorCode(none)).isEqualTo("INVALID_REFRESH_TOKEN");
        MvcResult garbage = postJson("/api/v1/auth/refresh", Map.of(), new Cookie(COOKIE, "garbage"));
        assertThat(garbage.getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void expiredRefreshTokenIsRejected() throws Exception {
        String email = uniqueEmail();
        MvcResult reg = register(email);
        String raw = refreshCookie(reg).getValue();
        var token = refreshTokens.findByTokenHash(TokenHasher.sha256(raw)).orElseThrow();
        token.setExpiresAt(Instant.now().minus(Duration.ofMinutes(1)));
        refreshTokens.save(token);

        MvcResult res = postJson("/api/v1/auth/refresh", Map.of(), new Cookie(COOKIE, raw));
        assertThat(res.getResponse().getStatus()).isEqualTo(401);
    }

    // ------------------------------------------------------------------ login failures

    @Test
    void wrongPasswordAndUnknownEmailGiveTheSameError() throws Exception {
        String email = uniqueEmail();
        register(email);

        MvcResult wrong = postJson("/api/v1/auth/login", Map.of("email", email, "password", "WrongPass1"));
        MvcResult unknown = postJson("/api/v1/auth/login", Map.of("email", uniqueEmail(), "password", "WrongPass1"));
        assertThat(wrong.getResponse().getStatus()).isEqualTo(401);
        assertThat(unknown.getResponse().getStatus()).isEqualTo(401);
        assertThat(errorCode(wrong)).isEqualTo("INVALID_CREDENTIALS");
        assertThat(body(wrong).path("error").path("message").asText())
                .isEqualTo(body(unknown).path("error").path("message").asText());
        assertThat(wrong.getResponse().getCookie(COOKIE)).isNull();
    }

    @Test
    void loginIsThrottledPerIpAndEmailAfterRepeatedFailures() throws Exception {
        String email = uniqueEmail();
        register(email);
        String ip = "10.77.1." + (int) (Math.random() * 200 + 1);

        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/v1/auth/login").with(fromIp(ip)).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("email", email, "password", "WrongPass1"))))
                    .andExpect(status().isUnauthorized());
        }
        // 6th attempt is blocked, even with the right password
        mvc.perform(post("/api/v1/auth/login").with(fromIp(ip)).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "password", PASSWORD))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("TOO_MANY_ATTEMPTS"));

        // another client address is not affected by the IP+email limit
        mvc.perform(post("/api/v1/auth/login").with(fromIp("10.88.9.9")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "password", PASSWORD))))
                .andExpect(status().isOk());
    }

    @Test
    void blockedUserCannotLoginRefreshOrUseExistingTokens() throws Exception {
        String email = uniqueEmail();
        MvcResult reg = register(email);
        String access = body(reg).path("data").path("accessToken").asText();
        Cookie cookie = refreshCookie(reg);
        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(access))).andExpect(status().isOk());

        User user = users.findByEmailIgnoreCase(email).orElseThrow();
        user.setStatus(UserStatus.BLOCKED);
        users.save(user);

        MvcResult login = postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD));
        assertThat(login.getResponse().getStatus()).isEqualTo(403);
        assertThat(errorCode(login)).isEqualTo("ACCOUNT_BLOCKED");

        mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(access)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        MvcResult refresh = postJson("/api/v1/auth/refresh", Map.of(), cookie);
        assertThat(refresh.getResponse().getStatus()).isEqualTo(403);
        assertThat(errorCode(refresh)).isEqualTo("ACCOUNT_BLOCKED");
        assertThat(refreshTokens.countByUserIdAndRevokedAtIsNull(user.getId())).isZero();
    }

    // ------------------------------------------------------------------ validation

    @Test
    void registrationValidationErrorsListTheFields() throws Exception {
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", " ", "email", "not-an-email", "phone", "12345", "password", "weak"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("name")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("email")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("phone")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("password")));

        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
    }

    // ------------------------------------------------------------------ password reset

    @Test
    void forgotPasswordAlwaysAnswers200AndOnlyCreatesATokenForRealUsers() throws Exception {
        String email = uniqueEmail();
        register(email);
        User user = users.findByEmailIgnoreCase(email).orElseThrow();

        MvcResult known = postJson("/api/v1/auth/forgot-password", Map.of("email", email.toUpperCase()));
        MvcResult unknown = postJson("/api/v1/auth/forgot-password", Map.of("email", uniqueEmail()));
        assertThat(known.getResponse().getStatus()).isEqualTo(200);
        assertThat(unknown.getResponse().getStatus()).isEqualTo(200);
        assertThat(known.getResponse().getContentAsString().replaceAll("\"timestamp\":\"[^\"]*\"", ""))
                .isEqualTo(unknown.getResponse().getContentAsString().replaceAll("\"timestamp\":\"[^\"]*\"", ""));

        long tokens = resetTokens.findAll().stream().filter(t -> t.getUser().getId().equals(user.getId())).count();
        assertThat(tokens).isEqualTo(1);

        // malformed e-mail is still a validation error (that reveals nothing about accounts)
        mvc.perform(post("/api/v1/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"nope\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void passwordResetHappyPathIsSingleUseAndRevokesSessions() throws Exception {
        String email = uniqueEmail();
        MvcResult reg = register(email);
        Cookie oldSession = refreshCookie(reg);
        User user = users.findByEmailIgnoreCase(email).orElseThrow();

        String raw = authService.issuePasswordResetToken(user);
        assertThat(resetTokens.findByTokenHash(raw)).isEmpty(); // only the hash is stored
        PasswordResetToken stored = resetTokens.findByTokenHash(TokenHasher.sha256(raw)).orElseThrow();
        assertThat(Duration.between(Instant.now(), stored.getExpiresAt()).toMinutes()).isBetween(28L, 30L);

        // weak new password is rejected without consuming the token
        MvcResult weak = postJson("/api/v1/auth/reset-password", Map.of("token", raw, "newPassword", "weak"));
        assertThat(weak.getResponse().getStatus()).isEqualTo(400);
        assertThat(errorCode(weak)).isEqualTo("VALIDATION_FAILED");

        MvcResult ok = postJson("/api/v1/auth/reset-password", Map.of("token", raw, "newPassword", "Brand0New"));
        assertThat(ok.getResponse().getStatus()).isEqualTo(200);

        // old password dead, new one works
        assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD))
                .getResponse().getStatus()).isEqualTo(401);
        assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", "Brand0New"))
                .getResponse().getStatus()).isEqualTo(200);

        // refresh tokens that existed before the reset are revoked
        assertThat(postJson("/api/v1/auth/refresh", Map.of(), oldSession).getResponse().getStatus()).isEqualTo(401);

        // token cannot be used twice
        MvcResult again = postJson("/api/v1/auth/reset-password", Map.of("token", raw, "newPassword", "Another1Pw"));
        assertThat(again.getResponse().getStatus()).isEqualTo(400);
        assertThat(errorCode(again)).isEqualTo("INVALID_RESET_TOKEN");
    }

    @Test
    void expiredOrUnknownResetTokenIsRejected() throws Exception {
        String email = uniqueEmail();
        register(email);
        User user = users.findByEmailIgnoreCase(email).orElseThrow();

        String raw = authService.issuePasswordResetToken(user);
        PasswordResetToken stored = resetTokens.findByTokenHash(TokenHasher.sha256(raw)).orElseThrow();
        stored.setExpiresAt(Instant.now().minus(Duration.ofMinutes(1)));
        resetTokens.save(stored);

        MvcResult expired = postJson("/api/v1/auth/reset-password", Map.of("token", raw, "newPassword", "Brand0New"));
        assertThat(expired.getResponse().getStatus()).isEqualTo(400);
        assertThat(errorCode(expired)).isEqualTo("INVALID_RESET_TOKEN");

        MvcResult unknown = postJson("/api/v1/auth/reset-password",
                Map.of("token", TokenHasher.newToken(), "newPassword", "Brand0New"));
        assertThat(unknown.getResponse().getStatus()).isEqualTo(400);
        assertThat(errorCode(unknown)).isEqualTo("INVALID_RESET_TOKEN");

        // the old password still works: nothing changed
        assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD))
                .getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void issuingANewResetTokenInvalidatesThePreviousOne() throws Exception {
        String email = uniqueEmail();
        register(email);
        User user = users.findByEmailIgnoreCase(email).orElseThrow();
        String first = authService.issuePasswordResetToken(user);
        String second = authService.issuePasswordResetToken(user);

        assertThat(postJson("/api/v1/auth/reset-password", Map.of("token", first, "newPassword", "Brand0New"))
                .getResponse().getStatus()).isEqualTo(400);
        assertThat(postJson("/api/v1/auth/reset-password", Map.of("token", second, "newPassword", "Brand0New"))
                .getResponse().getStatus()).isEqualTo(200);
    }

    // ------------------------------------------------------------------ profile

    @Test
    void profileReadUpdateAndPasswordChange() throws Exception {
        String email = uniqueEmail();
        MvcResult reg = register(email);
        String access = body(reg).path("data").path("accessToken").asText();
        Cookie oldSession = refreshCookie(reg);
        String auth = TestAuth.bearer(access);

        mvc.perform(put("/api/v1/me").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Asha V\",\"phone\":\"+91 8123456789\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Asha V"))
                .andExpect(jsonPath("$.data.phone").value("8123456789"))
                .andExpect(jsonPath("$.data.email").value(email));

        mvc.perform(put("/api/v1/me").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"phone\":\"123\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));

        // wrong current password
        mvc.perform(put("/api/v1/me/password").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"Nope12345\",\"newPassword\":\"Brand0New\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_CURRENT_PASSWORD"));
        // weak new password
        mvc.perform(put("/api/v1/me/password").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"short\"}"))
                .andExpect(status().isBadRequest());

        MvcResult changed = mvc.perform(put("/api/v1/me/password").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"Brand0New\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Set-Cookie", containsString(COOKIE + "=")))
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();
        assertThat(refreshCookie(changed)).isNotNull();

        // other sessions are signed out, new password works
        assertThat(postJson("/api/v1/auth/refresh", Map.of(), oldSession).getResponse().getStatus()).isEqualTo(401);
        assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", "Brand0New"))
                .getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void auditingSeesTheUserIdThroughAuthenticationName() throws Exception {
        // JpaAuditingConfig parses Authentication.getName(); our JwtAuthentication must give the id string
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                new com.maandhaga.security.JwtAuthentication(
                        new com.maandhaga.security.UserPrincipal(42L, "a@b.co", java.util.Set.of("CUSTOMER"))));
        try {
            assertThat(auditorAware.getCurrentAuditor()).contains(42L);
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
        // and through a real request the principal carries the same id
        TestAuth.TestUser u = testAuth.newCustomer();
        mvc.perform(get("/api/v1/me").header("Authorization", u.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(u.id()));
    }
}
