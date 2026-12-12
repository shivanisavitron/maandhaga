package com.maandhaga.payment;

import com.maandhaga.entity.enums.PaymentStatus;

/** Result of {@link PaymentGateway#refund}. {@code providerRefundId} is null for offline (COD) payouts. */
public record RefundOutcome(boolean offline, String providerRefundId, PaymentStatus resultingPaymentStatus) {
}
