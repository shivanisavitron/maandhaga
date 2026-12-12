package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.entity.enums.ReturnType;

/** A return or exchange request for one order line (customer view; the admin view adds the customer and order). */
public record ReturnDto(
        Long id,
        Long orderId,
        String orderNumber,
        Long orderItemId,
        String productName,
        String sku,
        String size,
        String color,
        String imageUrl,
        BigDecimal unitPrice,
        int quantity,
        ReturnType type,
        String reason,
        String reasonLabel,
        String comments,
        ReturnStatus status,
        String adminNote,
        List<RefundSummaryDto> refunds,
        Instant createdAt,
        Instant updatedAt) {
}
