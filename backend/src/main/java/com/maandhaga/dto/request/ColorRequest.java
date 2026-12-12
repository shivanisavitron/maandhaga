package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ColorRequest(
        @NotBlank(message = "is required") @Size(max = 60, message = "must be at most 60 characters") String name,
        @NotBlank(message = "is required") @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "must look like #RRGGBB") String hexCode) {
}
