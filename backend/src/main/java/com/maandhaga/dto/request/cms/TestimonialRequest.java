package com.maandhaga.dto.request.cms;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record TestimonialRequest(
        @NotBlank @Size(max = 120) String customerName,
        @Size(max = 120) String location,
        @NotBlank @Size(max = 1000) String quote,
        @NotNull @Min(1) @Max(5) Integer rating,
        @MediaUrl @Size(max = 500) String avatarUrl,
        @PositiveOrZero Integer sortOrder,
        Boolean active) {
}
