package com.maandhaga.payment;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

/**
 * Picks the {@link PaymentGateway} of a payment method and owns the few payment-row updates the order flow needs.
 * Order code depends on this class, never on a concrete gateway.
 */
@Service
public class PaymentService {

    public static final String ONLINE_PAYMENTS_DISABLED = "ONLINE_PAYMENTS_DISABLED";
    public static final String COD_DISABLED = "COD_DISABLED";
    public static final String PAYMENT_METHOD_UNAVAILABLE = "PAYMENT_METHOD_UNAVAILABLE";

    private final List<PaymentGateway> gateways;
    private final PaymentRepository paymentRepository;
    private final SiteSettingsService settings;

    public PaymentService(List<PaymentGateway> gateways, PaymentRepository paymentRepository,
            SiteSettingsService settings) {
        this.gateways = List.copyOf(gateways);
        this.paymentRepository = paymentRepository;
        this.settings = settings;
    }

    /**
     * The usable gateway for the method.
     *
     * @throws BusinessRuleException ONLINE_PAYMENTS_DISABLED, COD_DISABLED or PAYMENT_METHOD_UNAVAILABLE (setting on
     *         but no gateway adapter installed)
     */
    public PaymentGateway gatewayFor(PaymentMethod method) {
        BusinessRuleException problem = unavailability(method);
        if (problem != null) {
            throw problem;
        }
        return gateways.stream().filter(g -> g.method() == method && g.isAvailable()).findFirst().orElseThrow();
    }

    /** Null when the method can be used right now, else the reason (same codes as {@link #gatewayFor}). */
    public BusinessRuleException unavailability(PaymentMethod method) {
        if (method == PaymentMethod.ONLINE && !settings.getBoolean(SiteSettingKeys.PAYMENTS_ONLINE_ENABLED)) {
            return new BusinessRuleException(ONLINE_PAYMENTS_DISABLED, "Online payments are not available right now");
        }
        if (method == PaymentMethod.COD && !settings.getBoolean(SiteSettingKeys.COD_ENABLED)) {
            return new BusinessRuleException(COD_DISABLED, "Cash on delivery is not available right now");
        }
        boolean usable = gateways.stream().anyMatch(g -> g.method() == method && g.isAvailable());
        return usable ? null : new BusinessRuleException(PAYMENT_METHOD_UNAVAILABLE,
                "This payment method is not available");
    }

    public Optional<Payment> latestPayment(Long orderId) {
        return paymentRepository.findFirstByOrderIdOrderByIdDesc(orderId);
    }

    /** Cash was collected by the courier: the latest payment and the order's payment status become COD_COLLECTED. */
    @Transactional
    public void markCodCollected(Order order) {
        order.setPaymentStatus(PaymentStatus.COD_COLLECTED);
        latestPayment(order.getId()).ifPresent(p -> {
            p.setStatus(PaymentStatus.COD_COLLECTED);
            p.setCapturedAt(Instant.now());
            paymentRepository.save(p);
        });
    }

    /** The online payment was not completed (expired / failed order). */
    @Transactional
    public void markFailed(Order order, String reason) {
        order.setPaymentStatus(PaymentStatus.FAILED);
        latestPayment(order.getId()).ifPresent(p -> {
            p.setStatus(PaymentStatus.FAILED);
            p.setFailureReason(reason);
            paymentRepository.save(p);
        });
    }
}
