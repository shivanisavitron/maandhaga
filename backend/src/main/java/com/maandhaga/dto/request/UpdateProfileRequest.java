package com.maandhaga.dto.request;

import com.maandhaga.validation.IndianPhone;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank @Size(max = 120) String name,
        @IndianPhone String phone) {
}
