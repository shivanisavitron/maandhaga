package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.RefundStatus;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** PATCH admin/refunds/{id} body: the status to move to (APPROVED, PROCESSING, REFUNDED or FAILED). */
public record AdminRefundActionRequest(
        @NotNull(message = "is required") RefundStatus status,
        @Size(max = 500, message = "must be at most 500 characters") String note,
        @Size(max = 100, message = "must be at most 100 characters") String providerRefundId) {
}
