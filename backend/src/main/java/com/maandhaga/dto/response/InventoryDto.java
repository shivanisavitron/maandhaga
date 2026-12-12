package com.maandhaga.dto.response;

import java.time.Instant;

/** Stock of one variant (admin). lowStockThreshold is the per-variant override (null = global setting). */
public record InventoryDto(
        Long variantId,
        Long productId,
        String productName,
        String sku,
        String sizeLabel,
        String colorName,
        int onHand,
        int reserved,
        int available,
        Integer lowStockThreshold,
        int effectiveThreshold,
        boolean lowStock,
        boolean variantActive,
        Instant updatedAt) {
}
