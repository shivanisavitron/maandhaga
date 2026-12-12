package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Full admin view of a product including inactive variants, stock and every image. */
public record AdminProductDto(
        Long id,
        String name,
        String slug,
        String skuBase,
        String description,
        String fabric,
        String careInstructions,
        Long categoryId,
        String categoryName,
        BigDecimal mrp,
        BigDecimal salePrice,
        BigDecimal discountPct,
        String status,
        boolean featured,
        boolean festive,
        boolean newArrival,
        int soldCount,
        BigDecimal avgRating,
        int reviewCount,
        Long version,
        Instant createdAt,
        Instant updatedAt,
        List<Image> images,
        List<Variant> variants) {

    public record Image(Long id, String url, String altText, Long colorId, Long mediaAssetId, int sortOrder,
            boolean primary) {
    }

    public record Variant(
            Long id,
            String sku,
            Long sizeId,
            String sizeLabel,
            Long colorId,
            String colorName,
            String colorHex,
            BigDecimal priceOverride,
            boolean active,
            int onHand,
            int reserved,
            int available,
            Integer lowStockThreshold) {
    }
}
