package com.maandhaga.dto.response;

import java.time.Instant;

public record InventoryMovementDto(
        Long id,
        Long variantId,
        String type,
        int quantity,
        String reference,
        String note,
        Long actorUserId,
        Instant createdAt) {
}
