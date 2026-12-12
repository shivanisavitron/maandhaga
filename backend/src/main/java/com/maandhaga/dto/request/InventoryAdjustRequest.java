package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Admin stock correction: delta is added to on-hand stock (negative removes). A reason is mandatory. */
public record InventoryAdjustRequest(
        @NotNull(message = "is required") Integer delta,
        @NotBlank(message = "is required") @Size(max = 255, message = "must be at most 255 characters") String reason) {
}
