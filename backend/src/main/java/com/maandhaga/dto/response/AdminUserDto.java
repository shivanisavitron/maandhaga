package com.maandhaga.dto.response;

import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.UserStatus;

/** User row for the SUPER_ADMIN user management screens. */
public record AdminUserDto(
        Long id,
        String name,
        String email,
        String phone,
        List<String> roles,
        UserStatus status,
        boolean emailVerified,
        Instant lastLoginAt,
        Instant createdAt) {
}
