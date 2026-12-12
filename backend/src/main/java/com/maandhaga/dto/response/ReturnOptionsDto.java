package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;

/**
 * What the customer may still return from one order (GET orders/{orderNumber}/return-options). {@code eligible}
 * is false when the order as a whole cannot be returned; {@code reasonCode}/{@code reasonMessage} then say why.
 */
public record ReturnOptionsDto(
        String orderNumber,
        OrderStatus orderStatus,
        boolean eligible,
        String reasonCode,
        String reasonMessage,
        int windowDays,
        Instant returnableUntil,
        List<Item> items,
        List<ReturnReasonDto> reasons) {

    /** One order line: {@code returnableQuantity} is what can still be requested (0 while a request is open). */
    public record Item(
            Long orderItemId,
            String productName,
            String size,
            String color,
            String imageUrl,
            BigDecimal unitPrice,
            int orderedQuantity,
            int returnableQuantity,
            boolean hasOpenRequest) {
    }
}
