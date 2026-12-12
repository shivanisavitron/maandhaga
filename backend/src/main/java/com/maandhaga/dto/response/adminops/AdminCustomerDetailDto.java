package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.dto.response.AddressDto;
import com.maandhaga.entity.enums.UserStatus;

public record AdminCustomerDetailDto(
        Long id,
        String name,
        String email,
        String phone,
        UserStatus status,
        boolean emailVerified,
        Instant lastLoginAt,
        Instant createdAt,
        List<AddressDto> addresses,
        long orderCount,
        BigDecimal lifetimeValue,
        Instant lastOrderAt,
        AdminCustomerOrderDto lastOrder) {
}
