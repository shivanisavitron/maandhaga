package com.maandhaga.security;

import java.time.Duration;

import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** Builds the HttpOnly refresh-token cookie ({@code SameSite=Lax; Path=/api/v1/auth}). */
@Component
public class RefreshCookies {

    public static final String PATH = "/api/v1/auth";

    private final AuthProperties authProperties;
    private final JwtProperties jwtProperties;
    private final boolean secure;

    public RefreshCookies(AuthProperties authProperties, JwtProperties jwtProperties, Environment env) {
        this.authProperties = authProperties;
        this.jwtProperties = jwtProperties;
        this.secure = authProperties.isCookieSecure()
                || env.acceptsProfiles(Profiles.of("prod"))
                || env.getProperty("server.ssl.enabled", Boolean.class, false);
    }

    public String name() {
        return authProperties.getRefreshCookieName();
    }

    public boolean isSecure() {
        return secure;
    }

    /** The raw refresh token sent by the browser, or null. */
    public String read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie c : cookies) {
            if (name().equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) {
                return c.getValue();
            }
        }
        return null;
    }

    public void write(HttpServletResponse response, String rawToken) {
        add(response, build(rawToken, Duration.ofDays(jwtProperties.getRefreshTtlDays())));
    }

    public void clear(HttpServletResponse response) {
        add(response, build("", Duration.ZERO));
    }

    private ResponseCookie build(String value, Duration maxAge) {
        return ResponseCookie.from(name(), value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(PATH)
                .maxAge(maxAge)
                .build();
    }

    private static void add(HttpServletResponse response, ResponseCookie cookie) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
