package com.maandhaga.service;

import com.maandhaga.dto.response.AuthResponse;

/** A new session: the JSON body plus the raw refresh token that the controller puts into the cookie. */
public record AuthResult(AuthResponse response, String refreshToken) {
}
