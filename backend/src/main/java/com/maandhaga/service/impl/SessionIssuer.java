package com.maandhaga.service.impl;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.maandhaga.dto.response.AuthResponse;
import com.maandhaga.entity.RefreshToken;
import com.maandhaga.entity.User;
import com.maandhaga.mapper.UserMapper;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.security.JwtProperties;
import com.maandhaga.security.JwtService;
import com.maandhaga.security.TokenHasher;
import com.maandhaga.service.AuthResult;
import com.maandhaga.service.ClientInfo;

/** Creates refresh tokens (hashed at rest) and the matching access token. Joins the caller's transaction. */
@Component
class SessionIssuer {

    private final RefreshTokenRepository refreshTokens;
    private final JwtService jwtService;
    private final JwtProperties jwtProperties;

    SessionIssuer(RefreshTokenRepository refreshTokens, JwtService jwtService, JwtProperties jwtProperties) {
        this.refreshTokens = refreshTokens;
        this.jwtService = jwtService;
        this.jwtProperties = jwtProperties;
    }

    /** New login session = new rotation family. {@code user.getRoles()} must be loaded. */
    AuthResult start(User user, ClientInfo client) {
        return issue(user, UUID.randomUUID().toString().replace("-", ""), client);
    }

    /** Next token of an existing family. */
    AuthResult issue(User user, String familyId, ClientInfo client) {
        String raw = TokenHasher.newToken();
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setTokenHash(TokenHasher.sha256(raw));
        token.setFamilyId(familyId);
        token.setExpiresAt(Instant.now().plus(Duration.ofDays(jwtProperties.getRefreshTtlDays())));
        token.setUserAgent(client.userAgent());
        token.setIp(client.ip().length() > 64 ? client.ip().substring(0, 64) : client.ip());
        refreshTokens.save(token);

        String access = jwtService.generateAccessToken(user.getId(), user.getEmail(), UserMapper.roleNames(user));
        return new AuthResult(AuthResponse.of(access, jwtService.accessTtlSeconds(), UserMapper.toDto(user)), raw);
    }
}
