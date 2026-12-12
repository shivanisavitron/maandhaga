package com.maandhaga.service;

import jakarta.servlet.http.HttpServletRequest;

/** Where a request came from (stored on refresh tokens, used for throttling). */
public record ClientInfo(String ip, String userAgent) {

    public ClientInfo {
        ip = ip == null ? "unknown" : ip;
        userAgent = userAgent == null ? null : (userAgent.length() > 255 ? userAgent.substring(0, 255) : userAgent);
    }

    /**
     * Uses the servlet remote address. Behind a reverse proxy configure
     * {@code server.forward-headers-strategy=native} so Tomcat resolves the real client address.
     */
    public static ClientInfo from(HttpServletRequest request) {
        return new ClientInfo(request.getRemoteAddr(), request.getHeader("User-Agent"));
    }
}
