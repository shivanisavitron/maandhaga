package com.maandhaga.dto.request;

import com.maandhaga.validation.IndianPhone;
import com.maandhaga.validation.StrongPassword;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Customer registration")
public record RegisterRequest(
        @NotBlank @Size(max = 120) String name,
        @NotBlank @Email @Size(max = 190) String email,
        @IndianPhone String phone,
        @NotBlank @StrongPassword String password) {
}
