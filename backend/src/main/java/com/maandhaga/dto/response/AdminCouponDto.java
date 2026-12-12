package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.CouponType;

/**
 * @param status ACTIVE, DISABLED, SCHEDULED, EXPIRED or EXHAUSTED (derived, evaluated at response time)
 */
public record AdminCouponDto(
        Long id,
        String code,
        String description,
        CouponType type,
        BigDecimal value,
        BigDecimal maxDiscount,
        BigDecimal minOrderAmount,
        Instant startsAt,
        Instant expiresAt,
        Integer usageLimit,
        Integer perUserLimit,
        int usedCount,
        boolean enabled,
        String status,
        Instant createdAt,
        Instant updatedAt) {
}
