package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentStatus;

/**
 * GET admin/orders/{id} (and the result of every admin order action): the order as the customer sees it plus the
 * account, the payment row, the full status history with actors, all shipments and the next statuses allowed.
 */
public record AdminOrderDto(
        OrderDto order,
        Customer customer,
        Payment payment,
        List<HistoryEntry> history,
        List<OrderDto.ShipmentInfo> shipments,
        List<OrderStatus> allowedNextStatuses) {

    public record Customer(Long id, String name, String email, String phone) {
    }

    public record Payment(
            Long id,
            String provider,
            String method,
            BigDecimal amount,
            String currency,
            PaymentStatus status,
            String failureReason,
            Instant capturedAt) {
    }

    public record HistoryEntry(
            Long id,
            OrderStatus fromStatus,
            OrderStatus toStatus,
            String note,
            Long actorUserId,
            String actorName,
            Instant at) {
    }
}
