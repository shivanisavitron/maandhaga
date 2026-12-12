package com.maandhaga.service.impl;

import java.time.Instant;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import jakarta.persistence.EntityManager;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.dto.response.OrderSummaryDto;
import com.maandhaga.dto.response.OrderTrackingDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.OrderStatusHistory;
import com.maandhaga.entity.Refund;
import com.maandhaga.entity.Shipment;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.RefundStatus;
import com.maandhaga.entity.enums.ShipmentStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.payment.PaymentService;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.OrderStatusHistoryRepository;
import com.maandhaga.repository.RefundRepository;
import com.maandhaga.repository.ShipmentRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.CouponService;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.OrderStatusMachine;

@Service
public class OrderServiceImpl implements OrderService {

    public static final String ORDER_NOT_FOUND = "ORDER_NOT_FOUND";
    public static final String CANCELLATION_NOT_ALLOWED = "CANCELLATION_NOT_ALLOWED";

    /** Statuses the customer is told about by e-mail (return statuses are mailed by the returns task). */
    private static final Map<OrderStatus, String> MAIL_LABELS = new EnumMap<>(OrderStatus.class);

    static {
        MAIL_LABELS.put(OrderStatus.CONFIRMED, "Confirmed");
        MAIL_LABELS.put(OrderStatus.PROCESSING, "Being prepared");
        MAIL_LABELS.put(OrderStatus.SHIPPED, "Shipped");
        MAIL_LABELS.put(OrderStatus.OUT_FOR_DELIVERY, "Out for delivery");
        MAIL_LABELS.put(OrderStatus.DELIVERED, "Delivered");
        MAIL_LABELS.put(OrderStatus.CANCELLED, "Cancelled");
    }

    private final OrderRepository orderRepository;
    private final OrderItemRepository itemRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final ShipmentRepository shipmentRepository;
    private final RefundRepository refundRepository;
    private final InventoryService inventoryService;
    private final CouponService couponService;
    private final PaymentService paymentService;
    private final OrderStatusMachine machine;
    private final CancellationPolicy cancellationPolicy;
    private final OrderAssembler assembler;
    private final OrderNotifier notifier;
    private final EntityManager entityManager;

    public OrderServiceImpl(OrderRepository orderRepository, OrderItemRepository itemRepository,
            OrderStatusHistoryRepository historyRepository, ShipmentRepository shipmentRepository,
            RefundRepository refundRepository, InventoryService inventoryService,
            CouponService couponService, PaymentService paymentService, OrderStatusMachine machine,
            CancellationPolicy cancellationPolicy, OrderAssembler assembler, OrderNotifier notifier,
            EntityManager entityManager) {
        this.orderRepository = orderRepository;
        this.itemRepository = itemRepository;
        this.historyRepository = historyRepository;
        this.shipmentRepository = shipmentRepository;
        this.refundRepository = refundRepository;
        this.inventoryService = inventoryService;
        this.couponService = couponService;
        this.paymentService = paymentService;
        this.machine = machine;
        this.cancellationPolicy = cancellationPolicy;
        this.assembler = assembler;
        this.notifier = notifier;
        this.entityManager = entityManager;
    }

    // ---- customer views -----------------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public PageResponse<OrderSummaryDto> listMine(int page, int size) {
        long userId = CurrentUser.requireId();
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "placedAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<Order> orders = orderRepository.findByUserId(userId, pageable);
        List<OrderSummaryDto> items = assembler.toSummaries(orders.getContent());
        return new PageResponse<>(items, orders.getNumber(), orders.getSize(), orders.getTotalElements(),
                orders.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public OrderDto getMine(String orderNumber) {
        return assembler.toDto(findMine(orderNumber));
    }

    @Override
    @Transactional(readOnly = true)
    public OrderTrackingDto trackingMine(String orderNumber) {
        return assembler.toTracking(findMine(orderNumber));
    }

    @Override
    @Transactional
    public OrderDto cancelMine(String orderNumber, String reason) {
        Order order = findMine(orderNumber);
        Order cancelled = cancel(order, CurrentUser.requireId(), reason, false);
        return assembler.toDto(cancelled);
    }

    private Order findMine(String orderNumber) {
        long userId = CurrentUser.requireId();
        String number = orderNumber == null ? "" : orderNumber.trim();
        return orderRepository.findByOrderNumberAndUserId(number, userId)
                .orElseThrow(() -> new NotFoundException(ORDER_NOT_FOUND, "Order not found"));
    }

    // ---- cancellation -------------------------------------------------------------------------------------

    @Override
    @Transactional
    public Order cancel(Order order, Long actorUserId, String reason, boolean isAdmin) {
        Order o = lock(order.getId());
        OrderStatus from = o.getStatus();
        if (!isAdmin && !cancellationPolicy.customerMayCancel(from)) {
            throw new BusinessRuleException(CANCELLATION_NOT_ALLOWED,
                    "This order can no longer be cancelled online. Please contact us for help.");
        }
        machine.assertTransition(from, OrderStatus.CANCELLED);

        Map<Long, Integer> quantities = quantitiesByVariant(o);
        if (from == OrderStatus.PENDING_PAYMENT) {
            inventoryService.release(quantities, o.getOrderNumber()); // unpaid online order: only a hold exists
        } else {
            inventoryService.restock(quantities, o.getOrderNumber()); // stock was sold: put it back on the shelf
        }
        couponService.release(o.getId());

        String cleanReason = clean(reason);
        if (cleanReason == null) {
            cleanReason = isAdmin ? "Cancelled by the store" : "Cancelled by the customer";
        }
        Instant now = Instant.now();
        o.setStatus(OrderStatus.CANCELLED);
        o.setCancelledAt(now);
        o.setCancelReason(cleanReason);
        if (o.getPaymentStatus() == PaymentStatus.CAPTURED) {
            requestRefundForCancelledOrder(o, actorUserId, cleanReason);
        }
        orderRepository.saveAndFlush(o);
        recordHistory(o, from, OrderStatus.CANCELLED, cleanReason, actorUserId);
        notifyCustomer(o, OrderStatus.CANCELLED, from, cleanReason, null);
        return o;
    }

    private void requestRefundForCancelledOrder(Order o, Long actorUserId, String reason) {
        o.setPaymentStatus(PaymentStatus.REFUND_PENDING);
        paymentService.latestPayment(o.getId()).ifPresent(payment -> {
            payment.setStatus(PaymentStatus.REFUND_PENDING);
            Refund refund = new Refund();
            refund.setPayment(payment);
            refund.setOrder(o);
            refund.setAmount(o.getTotalAmount());
            refund.setStatus(RefundStatus.REQUESTED);
            refund.setReason("Order cancelled: " + reason);
            refund.setActorUserId(actorUserId);
            refundRepository.save(refund);
        });
    }

    // ---- transitions --------------------------------------------------------------------------------------

    @Override
    @Transactional
    public Order transition(Order order, OrderStatus to, Long actorUserId, String note, String trackingUrl) {
        if (to == OrderStatus.CANCELLED) {
            return cancel(order, actorUserId, note, true);
        }
        Order o = lock(order.getId());
        OrderStatus from = o.getStatus();
        machine.assertTransition(from, to);

        Instant now = Instant.now();
        o.setStatus(to);
        switch (to) {
            case CONFIRMED -> o.setConfirmedAt(now);
            case SHIPPED -> o.setShippedAt(now);
            case DELIVERED -> {
                if (o.getDeliveredAt() == null) { // a rejected return comes back to DELIVERED: keep the original date
                    o.setDeliveredAt(now);
                }
                if (o.getPaymentStatus() == PaymentStatus.COD_PENDING) {
                    paymentService.markCodCollected(o);
                }
            }
            default -> {
                // no timestamp for the other statuses
            }
        }
        if (to == OrderStatus.OUT_FOR_DELIVERY || to == OrderStatus.DELIVERED) {
            updateShipment(o, to, now);
        }
        orderRepository.saveAndFlush(o);
        recordHistory(o, from, to, clean(note), actorUserId);
        notifyCustomer(o, to, from, clean(note), trackingUrl);
        return o;
    }

    private void updateShipment(Order o, OrderStatus to, Instant now) {
        shipmentRepository.findFirstByOrderIdOrderByIdDesc(o.getId()).ifPresent(s -> {
            if (to == OrderStatus.OUT_FOR_DELIVERY) {
                s.setStatus(ShipmentStatus.OUT_FOR_DELIVERY);
            } else {
                s.setStatus(ShipmentStatus.DELIVERED);
                if (s.getDeliveredAt() == null) {
                    s.setDeliveredAt(now);
                }
            }
            shipmentRepository.save(s);
        });
    }

    // ---- shared helpers -----------------------------------------------------------------------------------

    @Override
    @Transactional
    public void recordHistory(Order order, OrderStatus from, OrderStatus to, String note, Long actorUserId) {
        OrderStatusHistory h = new OrderStatusHistory();
        h.setOrder(order);
        h.setFromStatus(from);
        h.setToStatus(to);
        h.setNote(note);
        h.setActorUserId(actorUserId);
        historyRepository.save(h);
    }

    @Override
    @Transactional
    public Order lock(long orderId) {
        Order locked = orderRepository.lockById(orderId)
                .orElseThrow(() -> new NotFoundException(ORDER_NOT_FOUND, "Order not found"));
        // the lock query returns an already-managed (possibly stale) instance as is: re-read the locked row
        entityManager.refresh(locked);
        return locked;
    }

    @Override
    @Transactional
    public boolean expirePending(long orderId) {
        Order o = lock(orderId);
        if (o.getStatus() != OrderStatus.PENDING_PAYMENT) {
            return false;
        }
        machine.assertTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.EXPIRED);
        inventoryService.release(quantitiesByVariant(o), o.getOrderNumber());
        couponService.release(o.getId());
        paymentService.markFailed(o, "Payment not completed in time");
        o.setStatus(OrderStatus.EXPIRED);
        orderRepository.saveAndFlush(o);
        recordHistory(o, OrderStatus.PENDING_PAYMENT, OrderStatus.EXPIRED, "Payment was not completed in time", null);
        return true;
    }

    private Map<Long, Integer> quantitiesByVariant(Order o) {
        Map<Long, Integer> map = new LinkedHashMap<>();
        for (OrderItem i : itemRepository.findByOrderIdOrderByIdAsc(o.getId())) {
            map.merge(i.getVariant().getId(), i.getQuantity(), Integer::sum);
        }
        return map;
    }

    private void notifyCustomer(Order o, OrderStatus to, OrderStatus from, String note, String trackingUrl) {
        String label = MAIL_LABELS.get(to);
        if (label == null || (to == OrderStatus.DELIVERED && from == OrderStatus.RETURN_REQUESTED)) {
            return;
        }
        notifier.statusChanged(o.getCustomerEmail(), o.getShipFullName(), o.getOrderNumber(), label, note,
                trackingUrl);
    }

    private static String clean(String text) {
        if (text == null) {
            return null;
        }
        String t = text.trim();
        return t.isEmpty() ? null : (t.length() > 500 ? t.substring(0, 500) : t);
    }
}
