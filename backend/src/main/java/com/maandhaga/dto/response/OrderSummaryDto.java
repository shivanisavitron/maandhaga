package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;

/** One row of GET orders (the customer's order history). {@code preview} holds up to 3 lines for thumbnails. */
public record OrderSummaryDto(
        Long id,
        String orderNumber,
        OrderStatus status,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        BigDecimal total,
        int itemCount,
        List<Preview> preview,
        Instant placedAt,
        boolean canCancel) {

    public record Preview(String productName, String size, String color, String imageUrl, int quantity) {
    }
}
