package com.maandhaga.payment;

import java.math.BigDecimal;
import java.util.Map;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.PaymentStatus;

/**
 * A way of paying for an order. The orders code only talks to this interface through {@link PaymentService}, so a
 * Razorpay adapter can be added later as one more {@code @Component} implementing it (method {@code ONLINE}, provider
 * {@code RAZORPAY}) without changing checkout, order or admin code. Only {@link CodPaymentGateway} is live now.
 * <p>All methods run inside the caller's transaction.
 */
public interface PaymentGateway {

    /** The customer-facing payment method this gateway serves. */
    PaymentMethod method();

    PaymentProvider provider();

    /** True when the method is enabled in the business settings and (for online gateways) configured. */
    boolean isAvailable();

    /**
     * Creates and persists the {@link Payment} row of a freshly built order and says which statuses the order starts
     * with: {@code PLACED}/{@code COD_PENDING} for cash on delivery, {@code PENDING_PAYMENT}/{@code CREATED} for an
     * online payment that still has to be completed (its stock is then reserved, not committed).
     */
    PaymentSetup createPayment(Order order);

    /**
     * Verifies a payment callback / client confirmation and returns the resulting payment status. Gateways without a
     * client-side confirmation (COD) reject the call.
     */
    PaymentStatus verify(Payment payment, Map<String, String> callbackData);

    /** Refunds {@code amount} of the payment. COD refunds are offline payouts recorded by the returns task. */
    RefundOutcome refund(Payment payment, BigDecimal amount, String reason);
}
