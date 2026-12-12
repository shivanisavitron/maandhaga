package com.maandhaga.dto.request;

import com.maandhaga.validation.StrongPassword;

import jakarta.validation.constraints.NotBlank;

public record AdminResetPasswordRequest(@NotBlank @StrongPassword String newPassword) {
}
