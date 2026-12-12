package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;

/** One row of the admin product table. totalAvailable sums available stock of active variants. */
public record AdminProductListItemDto(
        Long id,
        String name,
        String slug,
        String skuBase,
        Long categoryId,
        String categoryName,
        BigDecimal mrp,
        BigDecimal salePrice,
        BigDecimal discountPct,
        String status,
        String imageUrl,
        int variantCount,
        int totalAvailable,
        int soldCount,
        boolean featured,
        boolean festive,
        boolean newArrival,
        Instant updatedAt) {
}
