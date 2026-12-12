package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.entity.enums.ReturnType;
import com.maandhaga.service.ReturnAction;

/** Admin view of a return: the request, its customer and order, the actions allowed now, stock and refunds. */
public record AdminReturnDto(
        Long id,
        Long orderId,
        String orderNumber,
        OrderStatus orderStatus,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        BigDecimal orderTotal,
        Instant deliveredAt,
        Long customerId,
        String customerName,
        String customerEmail,
        String customerPhone,
        Long orderItemId,
        String productName,
        String sku,
        String size,
        String color,
        String imageUrl,
        BigDecimal unitPrice,
        int orderedQuantity,
        int quantity,
        ReturnType type,
        String reason,
        String reasonLabel,
        String comments,
        ReturnStatus status,
        String adminNote,
        List<ReturnAction> allowedActions,
        Integer restockedQuantity,
        List<RefundSummaryDto> refunds,
        Instant createdAt,
        Instant updatedAt) {
}
