package com.maandhaga.dto.request;

import jakarta.validation.constraints.Size;

/** POST orders/{orderNumber}/cancel body (the whole body is optional). */
public record CancelOrderRequest(@Size(max = 500, message = "must be at most 500 characters") String reason) {
}
