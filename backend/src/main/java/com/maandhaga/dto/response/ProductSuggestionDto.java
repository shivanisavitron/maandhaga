package com.maandhaga.dto.response;

import java.math.BigDecimal;

/** One autosuggest row. */
public record ProductSuggestionDto(String name, String slug, String imageUrl, BigDecimal price, String categoryName) {
}
