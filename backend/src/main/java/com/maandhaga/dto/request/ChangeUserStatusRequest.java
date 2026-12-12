package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.UserStatus;

import jakarta.validation.constraints.NotNull;

public record ChangeUserStatusRequest(@NotNull UserStatus status) {
}
