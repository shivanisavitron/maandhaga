package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.RefundStatus;

/**
 * A refund. {@code offline} is true for cash-on-delivery refunds (a manual payout, no provider id).
 * {@code refundableRemaining} is what can still be refunded on the payment (everything except FAILED refunds counts).
 */
public record RefundDto(
        Long id,
        Long orderId,
        String orderNumber,
        String customerName,
        String customerEmail,
        Long paymentId,
        PaymentProvider paymentProvider,
        PaymentStatus paymentStatus,
        BigDecimal paymentAmount,
        BigDecimal refundableRemaining,
        Long returnId,
        BigDecimal amount,
        RefundStatus status,
        boolean offline,
        String providerRefundId,
        String reason,
        Instant processedAt,
        Long actorUserId,
        String actorName,
        List<RefundStatus> allowedStatuses,
        Instant createdAt,
        Instant updatedAt) {
}
