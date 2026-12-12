package com.maandhaga.dto.request;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;

/**
 * POST admin/refunds body. Send {@code returnId} (a received return) or {@code orderId} (a cancelled prepaid order).
 * {@code amount} is optional: a return defaults to the line value net of its share of the discount, an order to
 * everything still refundable.
 */
public record RefundCreateRequest(
        Long returnId,
        Long orderId,
        @DecimalMin(value = "0.01", message = "must be at least 0.01")
        @Digits(integer = 10, fraction = 2, message = "must have at most 2 decimals") BigDecimal amount,
        @Size(max = 500, message = "must be at most 500 characters") String reason) {
}
