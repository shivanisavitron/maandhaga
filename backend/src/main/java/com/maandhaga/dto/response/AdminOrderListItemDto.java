package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;

/** One row of GET admin/orders. {@code customerName} is the name on the shipping address. */
public record AdminOrderListItemDto(
        Long id,
        String orderNumber,
        OrderStatus status,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        BigDecimal total,
        int itemCount,
        String customerName,
        String customerEmail,
        String customerPhone,
        Instant placedAt) {
}
