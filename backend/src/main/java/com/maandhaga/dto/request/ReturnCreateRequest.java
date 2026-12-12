package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.ReturnType;
import com.maandhaga.service.ReturnReason;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** POST orders/{orderNumber}/returns body: one order line per request. */
public record ReturnCreateRequest(
        @NotNull(message = "is required") Long orderItemId,
        @NotNull(message = "is required") @Min(value = 1, message = "must be at least 1") Integer quantity,
        ReturnType type,
        @NotNull(message = "is required") ReturnReason reason,
        @Size(max = 1000, message = "must be at most 1000 characters") String comments) {
}
