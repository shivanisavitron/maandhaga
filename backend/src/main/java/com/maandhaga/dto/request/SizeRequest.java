package com.maandhaga.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SizeRequest(
        @NotBlank(message = "is required") @Size(max = 20, message = "must be at most 20 characters") String label,
        @Min(value = 0, message = "must be 0 or more") Integer sortOrder) {
}
