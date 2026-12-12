package com.maandhaga.dto.request;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.CouponType;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Create / replace body of {@code admin/coupons}. Cross-field rules (PERCENT 1..100, expiry after start) are
 * checked by the service and answered with 400 INVALID_COUPON_VALUE / INVALID_COUPON_DATES.
 */
public record CouponRequest(
        @NotBlank(message = "is required")
        @Pattern(regexp = "^[A-Za-z0-9_-]{3,40}$", message = "must be 3-40 letters, digits, hyphen or underscore") String code,
        @Size(max = 255, message = "must be at most 255 characters") String description,
        @NotNull(message = "is required") CouponType type,
        @NotNull(message = "is required") @DecimalMin(value = "0.01", message = "must be greater than 0")
        @Digits(integer = 10, fraction = 2, message = "must have at most 2 decimals") BigDecimal value,
        @DecimalMin(value = "0.01", message = "must be greater than 0")
        @Digits(integer = 10, fraction = 2, message = "must have at most 2 decimals") BigDecimal maxDiscount,
        @DecimalMin(value = "0", message = "must be 0 or more")
        @Digits(integer = 10, fraction = 2, message = "must have at most 2 decimals") BigDecimal minOrderAmount,
        Instant startsAt,
        Instant expiresAt,
        @Min(value = 1, message = "must be at least 1") Integer usageLimit,
        @Min(value = 1, message = "must be at least 1") Integer perUserLimit,
        Boolean enabled) {
}
