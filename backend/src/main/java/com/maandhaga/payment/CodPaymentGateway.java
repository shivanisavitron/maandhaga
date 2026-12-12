package com.maandhaga.payment;

import java.math.BigDecimal;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

/** Cash on delivery: nothing is charged online; the courier collects the money (admin marks it collected on delivery). */
@Component
public class CodPaymentGateway implements PaymentGateway {

    private final PaymentRepository paymentRepository;
    private final SiteSettingsService settings;

    public CodPaymentGateway(PaymentRepository paymentRepository, SiteSettingsService settings) {
        this.paymentRepository = paymentRepository;
        this.settings = settings;
    }

    @Override
    public PaymentMethod method() {
        return PaymentMethod.COD;
    }

    @Override
    public PaymentProvider provider() {
        return PaymentProvider.COD;
    }

    @Override
    public boolean isAvailable() {
        return settings.getBoolean(SiteSettingKeys.COD_ENABLED);
    }

    @Override
    public PaymentSetup createPayment(Order order) {
        Payment payment = new Payment();
        payment.setOrder(order);
        payment.setProvider(PaymentProvider.COD);
        payment.setMethod("cod");
        payment.setAmount(MoneyUtil.of(order.getTotalAmount()));
        payment.setCurrency("INR");
        payment.setStatus(PaymentStatus.COD_PENDING);
        payment = paymentRepository.saveAndFlush(payment);
        return new PaymentSetup(payment, OrderStatus.PLACED, PaymentStatus.COD_PENDING, Map.of());
    }

    @Override
    public PaymentStatus verify(Payment payment, Map<String, String> callbackData) {
        throw new BusinessRuleException("PAYMENT_VERIFICATION_NOT_SUPPORTED",
                "Cash on delivery payments have no online confirmation");
    }

    @Override
    public RefundOutcome refund(Payment payment, BigDecimal amount, String reason) {
        // Nothing was captured online: a COD refund is a manual payout, tracked by the returns task.
        return new RefundOutcome(true, null, payment.getStatus());
    }
}
