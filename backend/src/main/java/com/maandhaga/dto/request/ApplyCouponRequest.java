package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ApplyCouponRequest(
        @NotBlank(message = "is required") @Size(max = 50, message = "must be at most 50 characters") String code) {
}
