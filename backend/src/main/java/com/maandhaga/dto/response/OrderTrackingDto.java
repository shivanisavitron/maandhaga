package com.maandhaga.dto.response;

import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentStatus;

/** GET orders/{orderNumber}/tracking: the status timeline (oldest first) plus the shipment, when there is one. */
public record OrderTrackingDto(
        String orderNumber,
        OrderStatus status,
        PaymentStatus paymentStatus,
        Instant placedAt,
        Instant deliveredAt,
        List<Event> history,
        OrderDto.ShipmentInfo shipment) {

    public record Event(OrderStatus fromStatus, OrderStatus toStatus, String note, Instant at) {
    }
}
