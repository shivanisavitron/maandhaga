package com.maandhaga.dto.request;

import java.util.List;

import jakarta.validation.constraints.NotEmpty;

/** New gallery order: the product's image ids in the desired order (must contain every image exactly once). */
public record ImageOrderRequest(@NotEmpty(message = "is required") List<Long> imageIds) {
}
