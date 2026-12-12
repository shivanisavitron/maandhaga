package com.maandhaga.service.impl;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.maandhaga.dto.response.AdminOrderDto;
import com.maandhaga.dto.response.AdminOrderListItemDto;
import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.dto.response.OrderSummaryDto;
import com.maandhaga.dto.response.OrderTrackingDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.OrderStatusHistory;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.Shipment;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderStatusHistoryRepository;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.repository.ShipmentRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.OrderStatusMachine;
import com.maandhaga.util.MoneyUtil;

/** Entity to DTO mapping for orders. Every method must run inside a transaction (lazy product/user references). */
@Component
public class OrderAssembler {

    /** Statuses an admin may choose from the order screen (SHIPPED goes through the shipment endpoint). */
    static final Set<OrderStatus> ADMIN_SETTABLE = Set.of(OrderStatus.CONFIRMED, OrderStatus.PROCESSING,
            OrderStatus.SHIPPED, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, OrderStatus.CANCELLED);

    private static final int PREVIEW_LINES = 3;

    private final OrderItemRepository itemRepository;
    private final ShipmentRepository shipmentRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final OrderStatusMachine machine;
    private final CancellationPolicy cancellationPolicy;

    public OrderAssembler(OrderItemRepository itemRepository, ShipmentRepository shipmentRepository,
            OrderStatusHistoryRepository historyRepository, PaymentRepository paymentRepository,
            UserRepository userRepository, OrderStatusMachine machine, CancellationPolicy cancellationPolicy) {
        this.itemRepository = itemRepository;
        this.shipmentRepository = shipmentRepository;
        this.historyRepository = historyRepository;
        this.paymentRepository = paymentRepository;
        this.userRepository = userRepository;
        this.machine = machine;
        this.cancellationPolicy = cancellationPolicy;
    }

    // ---- customer views -----------------------------------------------------------------------------------

    public OrderDto toDto(Order order) {
        return toDto(order, itemRepository.findByOrderIdOrderByIdAsc(order.getId()),
                shipmentRepository.findFirstByOrderIdOrderByIdDesc(order.getId()).orElse(null));
    }

    public OrderDto toDto(Order o, List<OrderItem> items, Shipment latestShipment) {
        List<OrderDto.Item> dtoItems = items.stream().map(OrderAssembler::toItem).toList();
        int itemCount = items.stream().mapToInt(OrderItem::getQuantity).sum();
        OrderDto.Address address = new OrderDto.Address(o.getShipFullName(), o.getShipPhone(), o.getShipLine1(),
                o.getShipLine2(), o.getShipLandmark(), o.getShipCity(), o.getShipState(), o.getShipPincode());
        return new OrderDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.getPaymentMethod(), o.getPaymentStatus(),
                MoneyUtil.of(o.getSubtotal()), MoneyUtil.of(o.getDiscountAmount()), MoneyUtil.of(o.getShippingAmount()),
                MoneyUtil.of(o.getCodFee()), MoneyUtil.of(o.getTaxIncluded()), MoneyUtil.of(o.getTotalAmount()),
                o.getCouponCode(), itemCount, dtoItems, address, o.getCustomerEmail(), o.getCustomerPhone(),
                o.getCustomerNote(), o.getPlacedAt(), o.getConfirmedAt(), o.getShippedAt(), o.getDeliveredAt(),
                o.getCancelledAt(), o.getCancelReason(), cancellationPolicy.customerMayCancel(o.getStatus()),
                latestShipment == null ? null : toShipment(latestShipment));
    }

    public List<OrderSummaryDto> toSummaries(List<Order> orders) {
        Map<Long, List<OrderItem>> itemsByOrder = itemsByOrder(orders);
        List<OrderSummaryDto> out = new ArrayList<>(orders.size());
        for (Order o : orders) {
            List<OrderItem> items = itemsByOrder.getOrDefault(o.getId(), List.of());
            List<OrderSummaryDto.Preview> preview = items.stream().limit(PREVIEW_LINES)
                    .map(i -> new OrderSummaryDto.Preview(i.getProductName(), i.getSizeLabel(), i.getColorName(),
                            i.getImageUrl(), i.getQuantity()))
                    .toList();
            out.add(new OrderSummaryDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.getPaymentMethod(),
                    o.getPaymentStatus(), MoneyUtil.of(o.getTotalAmount()),
                    items.stream().mapToInt(OrderItem::getQuantity).sum(), preview, o.getPlacedAt(),
                    cancellationPolicy.customerMayCancel(o.getStatus())));
        }
        return out;
    }

    public OrderTrackingDto toTracking(Order o) {
        List<OrderTrackingDto.Event> events = historyRepository.findByOrderIdOrderByCreatedAtAscIdAsc(o.getId())
                .stream().map(h -> new OrderTrackingDto.Event(h.getFromStatus(), h.getToStatus(), h.getNote(),
                        h.getCreatedAt()))
                .toList();
        Shipment shipment = shipmentRepository.findFirstByOrderIdOrderByIdDesc(o.getId()).orElse(null);
        return new OrderTrackingDto(o.getOrderNumber(), o.getStatus(), o.getPaymentStatus(), o.getPlacedAt(),
                o.getDeliveredAt(), events, shipment == null ? null : toShipment(shipment));
    }

    // ---- admin views --------------------------------------------------------------------------------------

    public AdminOrderListItemDto toAdminListItem(Order o, int itemCount) {
        return new AdminOrderListItemDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.getPaymentMethod(),
                o.getPaymentStatus(), MoneyUtil.of(o.getTotalAmount()), itemCount, o.getShipFullName(),
                o.getCustomerEmail(), o.getCustomerPhone() != null ? o.getCustomerPhone() : o.getShipPhone(),
                o.getPlacedAt());
    }

    public Map<Long, Integer> itemCounts(Collection<Order> orders) {
        Map<Long, Integer> counts = new HashMap<>();
        itemsByOrder(orders).forEach((id, items) ->
                counts.put(id, items.stream().mapToInt(OrderItem::getQuantity).sum()));
        return counts;
    }

    public AdminOrderDto toAdminDto(Order o) {
        List<OrderItem> items = itemRepository.findByOrderIdOrderByIdAsc(o.getId());
        List<Shipment> shipments = shipmentRepository.findByOrderIdOrderByIdDesc(o.getId());
        OrderDto dto = toDto(o, items, shipments.isEmpty() ? null : shipments.get(0));

        User u = o.getUser();
        AdminOrderDto.Customer customer = new AdminOrderDto.Customer(u.getId(), u.getName(), u.getEmail(),
                u.getPhone());

        Payment p = paymentRepository.findFirstByOrderIdOrderByIdDesc(o.getId()).orElse(null);
        AdminOrderDto.Payment payment = p == null ? null : new AdminOrderDto.Payment(p.getId(),
                p.getProvider().name(), p.getMethod(), MoneyUtil.of(p.getAmount()), p.getCurrency(), p.getStatus(),
                p.getFailureReason(), p.getCapturedAt());

        List<OrderStatusHistory> rows = historyRepository.findByOrderIdOrderByCreatedAtAscIdAsc(o.getId());
        Set<Long> actorIds = new LinkedHashSet<>();
        rows.forEach(h -> {
            if (h.getActorUserId() != null) {
                actorIds.add(h.getActorUserId());
            }
        });
        Map<Long, String> names = new HashMap<>();
        if (!actorIds.isEmpty()) {
            userRepository.findAllById(actorIds).forEach(a -> names.put(a.getId(), a.getName()));
        }
        List<AdminOrderDto.HistoryEntry> history = rows.stream()
                .map(h -> new AdminOrderDto.HistoryEntry(h.getId(), h.getFromStatus(), h.getToStatus(), h.getNote(),
                        h.getActorUserId(), h.getActorUserId() == null ? null : names.get(h.getActorUserId()),
                        h.getCreatedAt()))
                .toList();

        List<OrderStatus> next = machine.allowedFrom(o.getStatus()).stream()
                .filter(ADMIN_SETTABLE::contains).sorted().toList();
        return new AdminOrderDto(dto, customer, payment, history, shipments.stream().map(OrderAssembler::toShipment).toList(),
                next);
    }

    // ---- helpers ------------------------------------------------------------------------------------------

    private Map<Long, List<OrderItem>> itemsByOrder(Collection<Order> orders) {
        Map<Long, List<OrderItem>> map = new HashMap<>();
        if (orders.isEmpty()) {
            return map;
        }
        List<Long> ids = orders.stream().map(Order::getId).toList();
        for (OrderItem i : itemRepository.findByOrderIdIn(ids)) {
            map.computeIfAbsent(i.getOrder().getId(), k -> new ArrayList<>()).add(i);
        }
        map.values().forEach(list -> list.sort(java.util.Comparator.comparing(OrderItem::getId)));
        return map;
    }

    private static OrderDto.Item toItem(OrderItem i) {
        return new OrderDto.Item(i.getId(), i.getVariant().getId(), i.getProduct().getId(), i.getProductName(),
                i.getProduct().getSlug(), i.getSku(), i.getSizeLabel(), i.getColorName(), i.getImageUrl(),
                MoneyUtil.of(i.getUnitPrice()), MoneyUtil.of(i.getMrp()), i.getQuantity(),
                MoneyUtil.of(i.getLineTotal()));
    }

    static OrderDto.ShipmentInfo toShipment(Shipment s) {
        return new OrderDto.ShipmentInfo(s.getId(), s.getCourier(), s.getTrackingNumber(), s.getTrackingUrl(),
                s.getStatus(), s.getShippedAt(), s.getDeliveredAt());
    }
}
