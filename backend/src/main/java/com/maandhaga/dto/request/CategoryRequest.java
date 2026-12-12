package com.maandhaga.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Create or update a category. slug is generated from the name when blank. */
public record CategoryRequest(
        @NotBlank(message = "is required") @Size(max = 120, message = "must be at most 120 characters") String name,
        @Size(max = 140, message = "must be at most 140 characters") String slug,
        Long parentId,
        @Size(max = 500, message = "must be at most 500 characters") String imageUrl,
        @Size(max = 5000, message = "is too long") String description,
        @Min(value = 0, message = "must be 0 or more") Integer sortOrder,
        Boolean active,
        Boolean showOnHome) {
}
