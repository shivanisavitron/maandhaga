package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;

public record RecentOrderDto(
        Long id,
        String orderNumber,
        String customerName,
        String customerEmail,
        OrderStatus status,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        BigDecimal totalAmount,
        Instant placedAt) {
}
