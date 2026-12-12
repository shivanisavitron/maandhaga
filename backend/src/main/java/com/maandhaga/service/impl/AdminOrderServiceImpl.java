package com.maandhaga.service.impl;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ShipmentRequest;
import com.maandhaga.dto.response.AdminOrderDto;
import com.maandhaga.dto.response.AdminOrderListItemDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.AdminOrderService;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.ShipmentService;

@Service
public class AdminOrderServiceImpl implements AdminOrderService {

    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final ShipmentService shipmentService;
    private final OrderAssembler assembler;

    public AdminOrderServiceImpl(OrderRepository orderRepository, OrderService orderService,
            ShipmentService shipmentService, OrderAssembler assembler) {
        this.orderRepository = orderRepository;
        this.orderService = orderService;
        this.shipmentService = shipmentService;
        this.assembler = assembler;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminOrderListItemDto> list(String q, OrderStatus status, LocalDate from, LocalDate to,
            int page, int size) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new BadRequestException("INVALID_DATE_RANGE", "'to' must not be before 'from'");
        }
        String pattern = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        Instant fromInstant = from == null ? null : from.atStartOfDay(INDIA).toInstant();
        Instant toInstant = to == null ? null : to.plusDays(1).atStartOfDay(INDIA).toInstant();
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "placedAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<Order> orders = orderRepository.searchAdmin(pattern, status, fromInstant, toInstant, pageable);
        Map<Long, Integer> counts = assembler.itemCounts(orders.getContent());
        List<AdminOrderListItemDto> items = orders.getContent().stream()
                .map(o -> assembler.toAdminListItem(o, counts.getOrDefault(o.getId(), 0))).toList();
        return new PageResponse<>(items, orders.getNumber(), orders.getSize(), orders.getTotalElements(),
                orders.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public AdminOrderDto get(long id) {
        return assembler.toAdminDto(find(id));
    }

    @Override
    @Transactional
    public AdminOrderDto updateStatus(long id, OrderStatus status, String note) {
        Order order = find(id);
        if (status == OrderStatus.SHIPPED) {
            throw new BusinessRuleException("SHIPMENT_REQUIRED",
                    "Use the shipment action to ship an order (courier and tracking details)");
        }
        if (!OrderAssembler.ADMIN_SETTABLE.contains(status)) {
            throw new BusinessRuleException("STATUS_NOT_SETTABLE",
                    "Status " + status + " cannot be set manually");
        }
        long actor = CurrentUser.requireId();
        if (status == OrderStatus.CANCELLED) {
            if (note == null || note.isBlank()) {
                throw new BadRequestException("REASON_REQUIRED", "A reason is required to cancel an order");
            }
            orderService.cancel(order, actor, note, true);
        } else {
            orderService.transition(order, status, actor, note);
        }
        return reload(id);
    }

    @Override
    @Transactional
    public AdminOrderDto confirmCod(long id, String note) {
        Order order = find(id);
        if (order.getPaymentMethod() != PaymentMethod.COD) {
            throw new BusinessRuleException("NOT_A_COD_ORDER", "Only cash-on-delivery orders are confirmed this way");
        }
        orderService.transition(order, OrderStatus.CONFIRMED, CurrentUser.requireId(),
                note == null || note.isBlank() ? "Cash on delivery order confirmed" : note);
        return reload(id);
    }

    @Override
    @Transactional
    public AdminOrderDto ship(long id, ShipmentRequest request) {
        Order order = find(id);
        shipmentService.ship(order, request.courier(), request.trackingNumber(), request.trackingUrl(),
                CurrentUser.requireId());
        return reload(id);
    }

    @Override
    @Transactional
    public AdminOrderDto cancel(long id, String reason) {
        Order order = find(id);
        orderService.cancel(order, CurrentUser.requireId(), reason, true);
        return reload(id);
    }

    private Order find(long id) {
        return orderRepository.findWithUserById(id)
                .orElseThrow(() -> new NotFoundException(OrderServiceImpl.ORDER_NOT_FOUND, "Order not found"));
    }

    private AdminOrderDto reload(long id) {
        return assembler.toAdminDto(find(id));
    }
}
