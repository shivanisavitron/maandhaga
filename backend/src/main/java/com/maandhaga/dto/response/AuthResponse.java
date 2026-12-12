package com.maandhaga.dto.response;

/** Returned by register, login, refresh and change-password. The refresh token travels only in the HttpOnly cookie. */
public record AuthResponse(String accessToken, String tokenType, long expiresIn, UserDto user) {

    public static AuthResponse of(String accessToken, long expiresInSeconds, UserDto user) {
        return new AuthResponse(accessToken, "Bearer", expiresInSeconds, user);
    }
}
