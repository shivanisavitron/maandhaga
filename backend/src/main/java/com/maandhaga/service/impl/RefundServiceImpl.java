package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import jakarta.persistence.EntityManager;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.AdminRefundActionRequest;
import com.maandhaga.dto.request.RefundCreateRequest;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.RefundDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.Refund;
import com.maandhaga.entity.ReturnRequest;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.RefundStatus;
import com.maandhaga.entity.enums.ReturnType;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.payment.PaymentGateway;
import com.maandhaga.payment.RefundOutcome;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.repository.RefundRepository;
import com.maandhaga.repository.ReturnRequestRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.RefundService;
import com.maandhaga.util.MoneyUtil;

@Service
public class RefundServiceImpl implements RefundService {

    public static final String REFUND_NOT_FOUND = "REFUND_NOT_FOUND";
    public static final String REFUND_NOT_APPLICABLE = "REFUND_NOT_APPLICABLE";
    public static final String RETURN_NOT_RECEIVED = "RETURN_NOT_RECEIVED";
    public static final String PAYMENT_NOT_REFUNDABLE = "PAYMENT_NOT_REFUNDABLE";
    public static final String REFUND_EXCEEDS_PAYMENT = "REFUND_EXCEEDS_PAYMENT";
    public static final String REFUND_ALREADY_EXISTS = "REFUND_ALREADY_EXISTS";
    public static final String INVALID_REFUND_TRANSITION = "INVALID_REFUND_TRANSITION";

    private static final Map<RefundStatus, Set<RefundStatus>> NEXT = new EnumMap<>(RefundStatus.class);

    /** A payment can be refunded only after the money was actually taken (or while earlier refunds are open/done). */
    private static final Set<PaymentStatus> REFUNDABLE_PAYMENT = EnumSet.of(PaymentStatus.CAPTURED,
            PaymentStatus.COD_COLLECTED, PaymentStatus.REFUND_PENDING, PaymentStatus.PARTIALLY_REFUNDED);

    static {
        NEXT.put(RefundStatus.REQUESTED, EnumSet.of(RefundStatus.APPROVED, RefundStatus.FAILED));
        NEXT.put(RefundStatus.APPROVED, EnumSet.of(RefundStatus.PROCESSING, RefundStatus.FAILED));
        NEXT.put(RefundStatus.PROCESSING, EnumSet.of(RefundStatus.REFUNDED, RefundStatus.FAILED));
        NEXT.put(RefundStatus.REFUNDED, EnumSet.noneOf(RefundStatus.class));
        NEXT.put(RefundStatus.FAILED, EnumSet.noneOf(RefundStatus.class));
    }

    /** The statuses a refund in {@code from} may move to, in workflow order. */
    static List<RefundStatus> nextStatuses(RefundStatus from) {
        return java.util.Arrays.stream(RefundStatus.values()).filter(s -> NEXT.get(from).contains(s)).toList();
    }

    private final RefundRepository refundRepository;
    private final ReturnRequestRepository returnRepository;
    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final List<PaymentGateway> gateways;
    private final RefundAssembler assembler;
    private final ReturnNotifier notifier;
    private final EntityManager entityManager;

    public RefundServiceImpl(RefundRepository refundRepository, ReturnRequestRepository returnRepository,
            PaymentRepository paymentRepository, OrderRepository orderRepository, OrderService orderService,
            List<PaymentGateway> gateways, RefundAssembler assembler, ReturnNotifier notifier,
            EntityManager entityManager) {
        this.refundRepository = refundRepository;
        this.returnRepository = returnRepository;
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.orderService = orderService;
        this.gateways = List.copyOf(gateways);
        this.assembler = assembler;
        this.notifier = notifier;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<RefundDto> list(RefundStatus status, Long returnId, String q, int page, int size) {
        String pattern = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<Refund> refunds = refundRepository.searchAdmin(status, returnId, pattern, pageable);
        return new PageResponse<>(assembler.toDtos(refunds.getContent()), refunds.getNumber(), refunds.getSize(),
                refunds.getTotalElements(), refunds.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public RefundDto get(long id) {
        return assembler.toDto(find(id));
    }

    @Override
    @Transactional
    public RefundDto create(RefundCreateRequest request) {
        long actor = CurrentUser.requireId();
        if (request.returnId() == null && request.orderId() == null) {
            throw new BadRequestException("REFUND_TARGET_REQUIRED", "Send a returnId or an orderId");
        }
        long orderId;
        if (request.returnId() != null) {
            ReturnRequest probe = returnRepository.findById(request.returnId())
                    .orElseThrow(() -> new NotFoundException(ReturnServiceImpl.RETURN_NOT_FOUND, "Return request not found"));
            orderId = probe.getOrder().getId();
            if (request.orderId() != null && request.orderId() != orderId) {
                throw new BadRequestException("ORDER_MISMATCH", "The return does not belong to that order");
            }
        } else {
            orderId = request.orderId();
        }

        Order order = orderService.lock(orderId); // serialise with every other refund / return / cancel on the order
        ReturnRequest ret = null;
        if (request.returnId() != null) {
            ret = returnRepository.findById(request.returnId()).orElseThrow();
            entityManager.refresh(ret);
        }

        if (ret != null) {
            if (ret.getType() != ReturnType.RETURN) {
                throw new BusinessRuleException(REFUND_NOT_APPLICABLE, "Exchanges are not refunded");
            }
            if (!ReturnFlow.BACK_WITH_US.contains(ret.getStatus())) {
                throw new BusinessRuleException(RETURN_NOT_RECEIVED,
                        "A refund can be opened only after the returned item was received");
            }
            boolean active = refundRepository.findByReturnRequestIdOrderByIdAsc(ret.getId()).stream()
                    .anyMatch(f -> f.getStatus() != RefundStatus.FAILED);
            if (active) {
                throw new ConflictException(REFUND_ALREADY_EXISTS, "This return already has a refund");
            }
        } else if (order.getStatus() != OrderStatus.CANCELLED) {
            throw new BusinessRuleException(REFUND_NOT_APPLICABLE,
                    "Without a return, only a cancelled order can be refunded");
        }

        Payment payment = paymentRepository.findFirstByOrderIdOrderByIdDesc(orderId)
                .orElseThrow(() -> new BusinessRuleException(PAYMENT_NOT_REFUNDABLE, "The order has no payment"));
        if (ret == null && payment.getProvider() == PaymentProvider.COD) {
            throw new BusinessRuleException(REFUND_NOT_APPLICABLE,
                    "A cancelled cash-on-delivery order was never paid, so there is nothing to refund");
        }
        if (!REFUNDABLE_PAYMENT.contains(payment.getStatus())) {
            throw new BusinessRuleException(PAYMENT_NOT_REFUNDABLE,
                    "The payment is " + payment.getStatus() + " and cannot be refunded");
        }

        BigDecimal remaining = assembler.remaining(payment);
        BigDecimal amount = request.amount() != null ? MoneyUtil.of(request.amount())
                : MoneyUtil.min(defaultAmount(order, ret), remaining);
        if (!MoneyUtil.isPositive(amount) || MoneyUtil.gt(amount, remaining)) {
            throw new BusinessRuleException(REFUND_EXCEEDS_PAYMENT, "The refund amount must be between 0.01 and the "
                    + remaining.toPlainString() + " that is still refundable on this payment");
        }

        Refund refund = new Refund();
        refund.setPayment(payment);
        refund.setOrder(order);
        refund.setReturnRequest(ret);
        refund.setAmount(amount);
        refund.setStatus(RefundStatus.REQUESTED);
        refund.setReason(clean(request.reason(), ret != null ? "Return #" + ret.getId() : "Order cancelled"));
        refund.setActorUserId(actor);
        try {
            refund = refundRepository.saveAndFlush(refund);
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException(REFUND_ALREADY_EXISTS, "This return already has a refund");
        }
        syncPaymentStatus(order, payment);
        return assembler.toDto(refund);
    }

    @Override
    @Transactional
    public RefundDto update(long id, AdminRefundActionRequest request) {
        long actor = CurrentUser.requireId();
        Refund refund = find(id);
        Order order = orderService.lock(refund.getOrder().getId());
        entityManager.refresh(refund); // decide on the status read AFTER taking the lock

        RefundStatus to = request.status();
        if (!NEXT.get(refund.getStatus()).contains(to)) {
            throw new BusinessRuleException(INVALID_REFUND_TRANSITION,
                    "A refund that is " + refund.getStatus() + " cannot move to " + to);
        }
        String note = blankToNull(request.note());
        Payment payment = refund.getPayment();
        if (to == RefundStatus.FAILED) {
            if (note == null) {
                throw new BadRequestException("REASON_REQUIRED", "A note is required to mark a refund as failed");
            }
            refund.setReason(truncate((refund.getReason() == null ? "" : refund.getReason() + " | ") + "Failed: " + note));
            refund.setProcessedAt(Instant.now());
        } else if (to == RefundStatus.REFUNDED) {
            completeMoneyMovement(refund, payment, blankToNull(request.providerRefundId()), note);
        } else if (note != null) {
            refund.setReason(truncate((refund.getReason() == null ? "" : refund.getReason() + " | ") + note));
        }
        refund.setStatus(to);
        refund.setActorUserId(actor);
        try {
            refundRepository.saveAndFlush(refund);
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("PROVIDER_REFUND_ID_TAKEN", "That provider refund id is already recorded");
        }
        syncPaymentStatus(order, payment);

        if (to == RefundStatus.REFUNDED) {
            completeOrderIfAllRefunded(order, actor, refund);
            notifier.refundUpdated(order, "Refund processed",
                    "Your refund of Rs. " + refund.getAmount().toPlainString() + " has been processed"
                            + (payment.getProvider() == PaymentProvider.COD ? " (paid out by the store)." : "."));
        }
        return assembler.toDto(refund);
    }

    // ---- helpers ------------------------------------------------------------------------------------------

    /**
     * REFUNDED: COD refunds are offline payouts and never carry a provider id; for an online payment the id of the
     * gateway refund is recorded when the admin supplies it (no gateway adapter is installed yet, so the money is
     * moved outside this system). A gateway that is installed for the provider is asked first.
     */
    private void completeMoneyMovement(Refund refund, Payment payment, String providerRefundId, String note) {
        if (payment.getProvider() == PaymentProvider.COD) {
            if (providerRefundId != null) {
                throw new BadRequestException("PROVIDER_REFUND_ID_NOT_ALLOWED",
                        "Cash on delivery refunds are paid out manually and have no provider refund id");
            }
        } else {
            String id = providerRefundId;
            if (id == null) {
                PaymentGateway gateway = gateways.stream().filter(g -> g.provider() == payment.getProvider()).findFirst()
                        .orElse(null);
                if (gateway != null) {
                    RefundOutcome outcome = gateway.refund(payment, refund.getAmount(), refund.getReason());
                    id = outcome.providerRefundId();
                }
            }
            if (id != null && !id.equals(refund.getProviderRefundId()) && refundRepository.existsByProviderRefundId(id)) {
                throw new ConflictException("PROVIDER_REFUND_ID_TAKEN", "That provider refund id is already recorded");
            }
            refund.setProviderRefundId(id);
        }
        if (note != null) {
            refund.setReason(truncate((refund.getReason() == null ? "" : refund.getReason() + " | ") + note));
        }
        refund.setProcessedAt(Instant.now());
    }

    /**
     * Payment (and the order's copy) derived from the refund rows: fully refunded, else any open refund means
     * REFUND_PENDING, else partly refunded, else back to the status before any refund (COD_COLLECTED / CAPTURED).
     */
    private void syncPaymentStatus(Order order, Payment payment) {
        List<Refund> all = refundRepository.findByPaymentIdOrderByIdAsc(payment.getId());
        BigDecimal refunded = all.stream().filter(f -> f.getStatus() == RefundStatus.REFUNDED).map(Refund::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean open = all.stream().anyMatch(f -> f.getStatus() == RefundStatus.REQUESTED
                || f.getStatus() == RefundStatus.APPROVED || f.getStatus() == RefundStatus.PROCESSING);
        PaymentStatus status;
        if (refunded.signum() > 0 && refunded.compareTo(payment.getAmount()) >= 0) {
            status = PaymentStatus.REFUNDED;
        } else if (open) {
            status = PaymentStatus.REFUND_PENDING;
        } else if (refunded.signum() > 0) {
            status = PaymentStatus.PARTIALLY_REFUNDED;
        } else {
            status = payment.getProvider() == PaymentProvider.COD ? PaymentStatus.COD_COLLECTED : PaymentStatus.CAPTURED;
        }
        payment.setStatus(status);
        paymentRepository.save(payment);
        order.setPaymentStatus(status);
        orderRepository.saveAndFlush(order); // flushed before any OrderService call, which re-reads the order row
    }

    /** RETURNED to REFUNDED once every received RETURN request of the order has a refunded refund. */
    private void completeOrderIfAllRefunded(Order order, long actor, Refund refund) {
        if (order.getStatus() != OrderStatus.RETURNED) {
            return;
        }
        List<ReturnRequest> returns = returnRepository.findByOrderIdOrderByIdAsc(order.getId());
        boolean allRefunded = returns.stream()
                .filter(r -> r.getType() == ReturnType.RETURN && ReturnFlow.BACK_WITH_US.contains(r.getStatus()))
                .allMatch(r -> refundRepository.findByReturnRequestIdOrderByIdAsc(r.getId()).stream()
                        .anyMatch(f -> f.getStatus() == RefundStatus.REFUNDED));
        if (allRefunded) {
            orderService.transition(order, OrderStatus.REFUNDED, actor,
                    "Refund of Rs. " + refund.getAmount().toPlainString() + " completed");
        }
    }

    /** Line value net of the line's share of the order discount (shipping and COD fee are not refunded by default). */
    private BigDecimal defaultAmount(Order order, ReturnRequest ret) {
        if (ret == null) {
            return order.getTotalAmount();
        }
        OrderItem item = ret.getOrderItem();
        BigDecimal gross = MoneyUtil.multiply(item.getUnitPrice(), ret.getQuantity());
        BigDecimal share = BigDecimal.ZERO;
        if (order.getSubtotal() != null && order.getSubtotal().signum() > 0
                && order.getDiscountAmount() != null && order.getDiscountAmount().signum() > 0) {
            share = order.getDiscountAmount().multiply(gross).divide(order.getSubtotal(), 2, RoundingMode.HALF_UP);
        }
        return MoneyUtil.nonNegative(MoneyUtil.subtract(gross, share));
    }

    private Refund find(long id) {
        return refundRepository.findById(id)
                .orElseThrow(() -> new NotFoundException(REFUND_NOT_FOUND, "Refund not found"));
    }

    private static String clean(String text, String fallback) {
        String t = blankToNull(text);
        return truncate(t == null ? fallback : t);
    }

    private static String truncate(String text) {
        return text.length() > 500 ? text.substring(0, 500) : text;
    }

    private static String blankToNull(String text) {
        if (text == null) {
            return null;
        }
        String t = text.trim();
        return t.isEmpty() ? null : t;
    }
}
