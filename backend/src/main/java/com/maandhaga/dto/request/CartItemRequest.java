package com.maandhaga.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** POST cart/items body, and one guest item of POST cart/merge. */
public record CartItemRequest(
        @NotNull(message = "is required") Long variantId,
        @NotNull(message = "is required") @Min(value = 1, message = "must be at least 1")
        @Max(value = 9999, message = "must be at most 9999") Integer quantity) {
}
