package com.maandhaga.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/**
 * Edit one product image. altText and sortOrder are only changed when given; colorId is replaced as sent unless
 * clearColor is true (then the image applies to every colour); primary=true makes it the primary image.
 */
public record ImageUpdateRequest(
        @Size(max = 255, message = "must be at most 255 characters") String altText,
        Long colorId,
        Boolean clearColor,
        Boolean primary,
        @Min(value = 0, message = "must be 0 or more") Integer sortOrder) {
}
