package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.RoleName;

import jakarta.validation.constraints.NotNull;

public record ChangeUserRoleRequest(@NotNull RoleName role) {
}
