package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

/** Options for the shop filter sidebar, derived from ACTIVE products and their active variants. */
public record FilterOptionsDto(List<SizeDto> sizes, List<ColorDto> colors, BigDecimal minPrice, BigDecimal maxPrice) {
}
