package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

/** Product summary used by listings, the home page, related products and search. */
public record ProductCardDto(
        Long id,
        String slug,
        String name,
        String categoryName,
        String categorySlug,
        BigDecimal price,
        BigDecimal mrp,
        BigDecimal discountPct,
        String imageUrl,
        String hoverImageUrl,
        List<ColorSwatchDto> colors,
        boolean inStock,
        boolean featured,
        boolean newArrival,
        boolean festive,
        BigDecimal avgRating,
        int reviewCount) {
}
