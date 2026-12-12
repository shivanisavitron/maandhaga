package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.UserStatus;

public record AdminCustomerListItemDto(
        Long id,
        String name,
        String email,
        String phone,
        UserStatus status,
        boolean emailVerified,
        Instant lastLoginAt,
        Instant createdAt,
        long orderCount,
        BigDecimal lifetimeValue,
        Instant lastOrderAt) {
}
