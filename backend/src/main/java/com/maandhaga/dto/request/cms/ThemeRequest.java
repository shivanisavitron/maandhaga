package com.maandhaga.dto.request.cms;

import jakarta.validation.constraints.NotBlank;

/** The five palette tokens, each in #RRGGBB form. */
public record ThemeRequest(
        @NotBlank @HexColor String white,
        @NotBlank @HexColor String beige,
        @NotBlank @HexColor String nude,
        @NotBlank @HexColor String charcoal,
        @NotBlank @HexColor String muted) {
}
