package com.maandhaga.dto.request.cms;

import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

import jakarta.validation.constraints.NotEmpty;

/**
 * Batch settings update: {@code values} maps a setting key to a JSON value (number, boolean, string, or an
 * object for theme.colors). Either every value is valid and all are saved, or nothing is.
 */
public record SettingsUpdateRequest(@NotEmpty Map<String, JsonNode> values) {
}
