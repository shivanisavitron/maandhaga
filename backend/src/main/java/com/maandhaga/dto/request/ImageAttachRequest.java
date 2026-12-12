package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Attach an existing media-library asset to a product. */
public record ImageAttachRequest(
        @NotNull(message = "is required") Long mediaAssetId,
        Long colorId,
        @Size(max = 255, message = "must be at most 255 characters") String altText,
        Boolean primary) {
}
