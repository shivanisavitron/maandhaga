package com.maandhaga.dto.request.cms;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** Create/update a collection. A blank slug is generated from the name on create and kept on update. */
public record CollectionRequest(
        @NotBlank @Size(max = 150) String name,
        @Size(max = 170) @Pattern(regexp = "^$|^[a-z0-9]+(-[a-z0-9]+)*$",
                message = "Use lower-case letters, digits and single hyphens") String slug,
        @Size(max = 5000) String description,
        @MediaUrl @Size(max = 500) String imageUrl,
        @PositiveOrZero Integer sortOrder,
        Boolean active) {
}
