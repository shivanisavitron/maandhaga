package com.maandhaga.dto.request;

import java.math.BigDecimal;
import java.util.List;

/**
 * Parsed query of GET /products. {@code sizes} and {@code colors} are OR-ed within themselves (labels / names,
 * case-insensitive); all different filters are AND-ed. {@code sort} is one of newest, price_asc, price_desc,
 * popular, or null (relevance when q is given, otherwise newest).
 */
public record ProductSearchCriteria(
        String q,
        String category,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        List<String> sizes,
        List<String> colors,
        Boolean inStock,
        String sort,
        int page,
        int limit) {
}
