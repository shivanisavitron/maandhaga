package com.maandhaga.dto.request.cms;

import java.util.List;

import com.maandhaga.entity.enums.BannerPlacement;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The complete, ordered list of banner ids of one placement. */
public record BannerReorderRequest(
        @NotNull BannerPlacement placement,
        @NotEmpty @Size(max = 500) List<@NotNull Long> ids) {
}
