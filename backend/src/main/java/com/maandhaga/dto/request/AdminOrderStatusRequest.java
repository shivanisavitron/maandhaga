package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.OrderStatus;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** PATCH admin/orders/{id}/status body. {@code note} is shown to the customer (timeline and e-mail). */
public record AdminOrderStatusRequest(
        @NotNull(message = "is required") OrderStatus status,
        @Size(max = 500, message = "must be at most 500 characters") String note) {
}
