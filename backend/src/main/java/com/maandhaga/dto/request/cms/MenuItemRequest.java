package com.maandhaga.dto.request.cms;

import com.maandhaga.entity.enums.MenuGroup;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record MenuItemRequest(
        @NotNull MenuGroup menu,
        @NotBlank @Size(max = 100) String label,
        @NotBlank @LinkUrl @Size(max = 500) String url,
        @PositiveOrZero Integer sortOrder,
        Boolean active,
        Boolean openInNewTab) {
}
