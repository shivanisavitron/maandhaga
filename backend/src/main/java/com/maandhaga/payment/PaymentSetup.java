package com.maandhaga.payment;

import java.util.Map;

import com.maandhaga.entity.Payment;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentStatus;

/**
 * Result of {@link PaymentGateway#createPayment}: the persisted payment, the statuses a new order starts with and
 * (for online gateways) data the browser needs to complete the payment, e.g. a provider order id.
 */
public record PaymentSetup(Payment payment, OrderStatus initialOrderStatus, PaymentStatus initialPaymentStatus,
        Map<String, String> clientData) {

    public PaymentSetup {
        clientData = clientData == null ? Map.of() : Map.copyOf(clientData);
    }

    /** True when the order is already placed (stock is sold directly) rather than waiting for payment (stock reserved). */
    public boolean placedImmediately() {
        return initialOrderStatus == OrderStatus.PLACED;
    }
}
