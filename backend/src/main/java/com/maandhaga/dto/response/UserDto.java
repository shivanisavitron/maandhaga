package com.maandhaga.dto.response;

import java.time.Instant;
import java.util.List;

/** The signed-in user (profile). */
public record UserDto(
        Long id,
        String name,
        String email,
        String phone,
        List<String> roles,
        boolean emailVerified,
        Instant createdAt) {
}
