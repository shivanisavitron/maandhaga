package com.maandhaga.dto.request.cms;

import java.time.Instant;

import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.TextPosition;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Create/update a banner. Null {@code active}, {@code textPosition} and {@code sortOrder} keep the current value
 * (defaults on create: active, LEFT, appended at the end of the placement).
 */
public record BannerRequest(
        @NotNull BannerPlacement placement,
        @Size(max = 200) String title,
        @Size(max = 300) String subtitle,
        @Size(max = 60) String cta1Label,
        @LinkUrl @Size(max = 500) String cta1Url,
        @Size(max = 60) String cta2Label,
        @LinkUrl @Size(max = 500) String cta2Url,
        @NotBlank @MediaUrl @Size(max = 500) String imageUrl,
        @MediaUrl @Size(max = 500) String mobileImageUrl,
        TextPosition textPosition,
        @PositiveOrZero Integer sortOrder,
        Boolean active,
        Instant startsAt,
        Instant endsAt) {
}
