package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import com.maandhaga.dto.response.RefundDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.Refund;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.RefundStatus;
import com.maandhaga.repository.RefundRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.util.MoneyUtil;

/** Entity to DTO mapping for refunds. Every method must run inside a transaction (lazy references). */
@Component
public class RefundAssembler {

    /** Refunds that count against the payment: everything except FAILED. */
    static final Set<RefundStatus> COUNTED = EnumSet.of(RefundStatus.REQUESTED, RefundStatus.APPROVED,
            RefundStatus.PROCESSING, RefundStatus.REFUNDED);

    private final RefundRepository refundRepository;
    private final UserRepository userRepository;

    public RefundAssembler(RefundRepository refundRepository, UserRepository userRepository) {
        this.refundRepository = refundRepository;
        this.userRepository = userRepository;
    }

    /** What can still be refunded on the payment: its amount minus every refund that is not FAILED. */
    BigDecimal remaining(Payment payment) {
        BigDecimal counted = refundRepository.sumAmountByPaymentIdAndStatusIn(payment.getId(), COUNTED);
        return MoneyUtil.nonNegative(MoneyUtil.subtract(payment.getAmount(), counted));
    }

    public RefundDto toDto(Refund f) {
        return toDtos(List.of(f)).get(0);
    }

    public List<RefundDto> toDtos(List<Refund> refunds) {
        Map<Long, BigDecimal> remainingByPayment = new HashMap<>();
        Map<Long, String> actors = userRepository
                .findAllById(refunds.stream().map(Refund::getActorUserId).filter(java.util.Objects::nonNull)
                        .collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(User::getId, User::getName));
        return refunds.stream().map(f -> {
            Order o = f.getOrder();
            Payment p = f.getPayment();
            BigDecimal remaining = remainingByPayment.computeIfAbsent(p.getId(), id -> remaining(p));
            return new RefundDto(f.getId(), o.getId(), o.getOrderNumber(), o.getShipFullName(), o.getCustomerEmail(),
                    p.getId(), p.getProvider(), p.getStatus(), p.getAmount(), remaining,
                    f.getReturnRequest() == null ? null : f.getReturnRequest().getId(), f.getAmount(), f.getStatus(),
                    p.getProvider() == PaymentProvider.COD, f.getProviderRefundId(), f.getReason(), f.getProcessedAt(),
                    f.getActorUserId(), f.getActorUserId() == null ? null : actors.get(f.getActorUserId()),
                    RefundServiceImpl.nextStatuses(f.getStatus()), f.getCreatedAt(), f.getUpdatedAt());
        }).toList();
    }
}
