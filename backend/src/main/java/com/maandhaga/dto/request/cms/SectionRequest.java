package com.maandhaga.dto.request.cms;

import com.fasterxml.jackson.databind.JsonNode;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Edit a homepage section. {@code title}/{@code subtitle} replace the stored text; null visible, sortOrder
 * and config keep the current value. {@code config} must be a JSON object.
 */
public record SectionRequest(
        @Size(max = 200) String title,
        @Size(max = 300) String subtitle,
        Boolean visible,
        @PositiveOrZero Integer sortOrder,
        JsonNode config) {
}
