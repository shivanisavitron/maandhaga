package com.maandhaga.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** PATCH cart/items/{itemId} body: the new absolute quantity (use DELETE to remove the line). */
public record CartQuantityRequest(
        @NotNull(message = "is required") @Min(value = 1, message = "must be at least 1")
        @Max(value = 9999, message = "must be at most 9999") Integer quantity) {
}
