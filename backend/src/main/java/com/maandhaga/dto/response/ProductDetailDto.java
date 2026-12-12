package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.util.List;

/** Full product detail page payload. Variants are listed flat and also grouped as size and colour options. */
public record ProductDetailDto(
        Long id,
        String slug,
        String name,
        String sku,
        String description,
        String fabric,
        String careInstructions,
        CategoryRef category,
        BigDecimal price,
        BigDecimal mrp,
        BigDecimal discountPct,
        boolean inStock,
        boolean featured,
        boolean newArrival,
        boolean festive,
        BigDecimal avgRating,
        int reviewCount,
        List<Image> images,
        List<SizeOption> sizes,
        List<ColorOption> colors,
        List<Variant> variants) {

    public record CategoryRef(Long id, String name, String slug) {
    }

    public record Image(Long id, String url, String altText, Long colorId, boolean primary, int sortOrder) {
    }

    public record SizeOption(Long id, String label, boolean inStock) {
    }

    public record ColorOption(Long id, String name, String hexCode, boolean inStock) {
    }

    /** availableQty is capped at the checkout.maxQtyPerItem setting so exact stock levels are not exposed. */
    public record Variant(
            Long id,
            String sku,
            Long sizeId,
            String sizeLabel,
            Long colorId,
            String colorName,
            String colorHex,
            BigDecimal price,
            BigDecimal mrp,
            BigDecimal discountPct,
            boolean inStock,
            int availableQty,
            boolean lowStock) {
    }
}
