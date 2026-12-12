package com.maandhaga.dto.request.adminops;

import com.maandhaga.entity.enums.ReviewStatus;

import jakarta.validation.constraints.NotNull;

/** Target status of a moderation action: APPROVED or REJECTED. */
public record ReviewModerationRequest(@NotNull ReviewStatus status) {
}
