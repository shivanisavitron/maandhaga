package com.maandhaga.dto.request;

import com.maandhaga.entity.enums.ProductStatus;

import jakarta.validation.constraints.NotNull;

public record ProductStatusRequest(@NotNull(message = "is required") ProductStatus status) {
}
