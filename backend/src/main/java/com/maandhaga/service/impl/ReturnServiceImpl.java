package com.maandhaga.service.impl;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import jakarta.persistence.EntityManager;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ReturnCreateRequest;
import com.maandhaga.dto.response.AdminReturnDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReturnDto;
import com.maandhaga.dto.response.ReturnOptionsDto;
import com.maandhaga.dto.response.ReturnReasonDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.ReturnRequest;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.entity.enums.ReturnType;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ReturnRequestRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.ReturnAction;
import com.maandhaga.service.ReturnReason;
import com.maandhaga.service.ReturnService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

@Service
public class ReturnServiceImpl implements ReturnService {

    public static final String RETURN_NOT_FOUND = "RETURN_NOT_FOUND";
    public static final String RETURN_NOT_ALLOWED = "RETURN_NOT_ALLOWED";
    public static final String RETURN_WINDOW_EXPIRED = "RETURN_WINDOW_EXPIRED";
    public static final String RETURN_QUANTITY_EXCEEDED = "RETURN_QUANTITY_EXCEEDED";
    public static final String RETURN_ALREADY_OPEN = "RETURN_ALREADY_OPEN";
    public static final String INVALID_RETURN_TRANSITION = "INVALID_RETURN_TRANSITION";

    private final ReturnRequestRepository returnRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository itemRepository;
    private final UserRepository userRepository;
    private final OrderService orderService;
    private final InventoryService inventoryService;
    private final SiteSettingsService settings;
    private final ReturnAssembler assembler;
    private final ReturnNotifier notifier;
    private final EntityManager entityManager;

    public ReturnServiceImpl(ReturnRequestRepository returnRepository, OrderRepository orderRepository,
            OrderItemRepository itemRepository, UserRepository userRepository, OrderService orderService,
            InventoryService inventoryService, SiteSettingsService settings, ReturnAssembler assembler,
            ReturnNotifier notifier, EntityManager entityManager) {
        this.returnRepository = returnRepository;
        this.orderRepository = orderRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.orderService = orderService;
        this.inventoryService = inventoryService;
        this.settings = settings;
        this.assembler = assembler;
        this.notifier = notifier;
        this.entityManager = entityManager;
    }

    // ---- customer -----------------------------------------------------------------------------------------

    @Override
    public List<ReturnReasonDto> reasons() {
        return Arrays.stream(ReturnReason.values()).map(r -> new ReturnReasonDto(r.name(), r.label())).toList();
    }

    @Override
    @Transactional
    public ReturnDto create(String orderNumber, ReturnCreateRequest request) {
        long userId = CurrentUser.requireId();
        Order found = findMine(orderNumber, userId);
        Order order = orderService.lock(found.getId()); // serialise with every other writer of this order

        BusinessRuleException blocked = orderBlocker(order);
        if (blocked != null) {
            throw blocked;
        }
        OrderItem item = itemRepository.findByOrderIdOrderByIdAsc(order.getId()).stream()
                .filter(i -> i.getId().equals(request.orderItemId())).findFirst()
                .orElseThrow(() -> new NotFoundException("ORDER_ITEM_NOT_FOUND", "That item is not part of this order"));
        if (request.reason() == ReturnReason.OTHER && (request.comments() == null || request.comments().isBlank())) {
            throw new BadRequestException("COMMENTS_REQUIRED", "Please tell us more in the comments");
        }

        List<ReturnRequest> existing = returnRepository.findByOrderIdOrderByIdAsc(order.getId());
        boolean open = existing.stream().anyMatch(r -> r.getOrderItem().getId().equals(item.getId())
                && ReturnFlow.OPEN.contains(r.getStatus()));
        if (open) {
            throw new ConflictException(RETURN_ALREADY_OPEN,
                    "There is already an open return or exchange request for this item");
        }
        int returnable = returnableQuantity(item, existing);
        int quantity = request.quantity();
        if (quantity > returnable) {
            throw new BusinessRuleException(RETURN_QUANTITY_EXCEEDED, returnable <= 0
                    ? "Every unit of this item has already been returned or is being returned"
                    : "At most " + returnable + " unit(s) of this item can still be returned");
        }

        ReturnRequest r = new ReturnRequest();
        r.setOrder(order);
        r.setOrderItem(item);
        r.setUser(userRepository.getReferenceById(userId));
        r.setType(request.type() == null ? ReturnType.RETURN : request.type());
        r.setQuantity(quantity);
        r.setReason(request.reason().name());
        r.setComments(blankToNull(request.comments()));
        r.setStatus(ReturnStatus.REQUESTED);
        r = returnRepository.saveAndFlush(r);

        if (order.getStatus() == OrderStatus.DELIVERED) {
            orderService.transition(order, OrderStatus.RETURN_REQUESTED, userId,
                    (r.getType() == ReturnType.EXCHANGE ? "Exchange" : "Return") + " requested: "
                            + item.getProductName() + " x" + quantity);
        }
        notifier.returnUpdated(order, "Requested", null);
        return assembler.toDto(r);
    }

    @Override
    @Transactional(readOnly = true)
    public ReturnOptionsDto options(String orderNumber) {
        Order order = findMine(orderNumber, CurrentUser.requireId());
        int windowDays = windowDays();
        BusinessRuleException blocked = orderBlocker(order);
        List<ReturnRequest> existing = returnRepository.findByOrderIdOrderByIdAsc(order.getId());
        List<ReturnOptionsDto.Item> items = itemRepository.findByOrderIdOrderByIdAsc(order.getId()).stream()
                .map(i -> {
                    boolean open = existing.stream().anyMatch(r -> r.getOrderItem().getId().equals(i.getId())
                            && ReturnFlow.OPEN.contains(r.getStatus()));
                    int returnable = blocked != null || open ? 0 : returnableQuantity(i, existing);
                    return new ReturnOptionsDto.Item(i.getId(), i.getProductName(), i.getSizeLabel(),
                            i.getColorName(), i.getImageUrl(), i.getUnitPrice(), i.getQuantity(), returnable, open);
                }).toList();
        Instant until = order.getDeliveredAt() == null ? null : ReturnFlow.windowEnd(order.getDeliveredAt(), windowDays);
        boolean eligible = blocked == null && items.stream().anyMatch(i -> i.returnableQuantity() > 0);
        String code = blocked != null ? blocked.getCode() : (eligible ? null : RETURN_QUANTITY_EXCEEDED);
        String message = blocked != null ? blocked.getMessage()
                : (eligible ? null : "Every item of this order has already been returned or has an open request");
        return new ReturnOptionsDto(order.getOrderNumber(), order.getStatus(), eligible, code, message, windowDays,
                until, items, reasons());
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ReturnDto> listMine(int page, int size) {
        long userId = CurrentUser.requireId();
        Page<ReturnRequest> returns = returnRepository.findByUserId(userId, pageable(page, size));
        return new PageResponse<>(assembler.toDtos(returns.getContent()), returns.getNumber(), returns.getSize(),
                returns.getTotalElements(), returns.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public ReturnDto getMine(long id) {
        ReturnRequest r = returnRepository.findByIdAndUserId(id, CurrentUser.requireId())
                .orElseThrow(() -> new NotFoundException(RETURN_NOT_FOUND, "Return request not found"));
        return assembler.toDto(r);
    }

    // ---- admin --------------------------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminReturnDto> adminList(ReturnStatus status, String q, int page, int size) {
        String pattern = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        Page<ReturnRequest> returns = returnRepository.searchAdmin(status, pattern, pageable(page, size));
        List<AdminReturnDto> items = returns.getContent().stream().map(assembler::toAdminDto).toList();
        return new PageResponse<>(items, returns.getNumber(), returns.getSize(), returns.getTotalElements(),
                returns.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public AdminReturnDto adminGet(long id) {
        return assembler.toAdminDto(find(id));
    }

    @Override
    @Transactional
    public AdminReturnDto adminAct(long id, ReturnAction action, String note, boolean restock) {
        long actor = CurrentUser.requireId();
        ReturnRequest r = find(id);
        Order order = orderService.lock(r.getOrder().getId());
        entityManager.refresh(r); // the status decided on must be the one read AFTER taking the lock

        if (!ReturnFlow.allowed(action, r.getStatus())) {
            throw new BusinessRuleException(INVALID_RETURN_TRANSITION,
                    "A return request that is " + r.getStatus() + " cannot be changed with " + action);
        }
        String cleanNote = blankToNull(note);
        if (action == ReturnAction.REJECT && cleanNote == null) {
            throw new BadRequestException("REASON_REQUIRED", "A note is required to reject a return request");
        }
        ReturnStatus to = ReturnFlow.target(action);
        r.setStatus(to);
        if (cleanNote != null) {
            r.setAdminNote(cleanNote);
        }
        returnRepository.saveAndFlush(r);

        if (action == ReturnAction.MARK_RECEIVED && restock) {
            Long variantId = r.getOrderItem().getVariant().getId();
            inventoryService.restock(Map.of(variantId, r.getQuantity()), ReturnAssembler.restockReference(r.getId()));
        }
        if (action == ReturnAction.REJECT || action == ReturnAction.MARK_RECEIVED) {
            settleOrder(order, actor, r, to);
        }
        notifier.returnUpdated(order, label(action), cleanNote);
        return assembler.toAdminDto(r);
    }

    // ---- helpers ------------------------------------------------------------------------------------------

    /**
     * Leaves RETURN_REQUESTED once no request of the order is open: RETURNED when a RETURN-type request came back,
     * DELIVERED otherwise. Any other order status is left alone.
     */
    private void settleOrder(Order order, long actor, ReturnRequest changed, ReturnStatus to) {
        if (order.getStatus() != OrderStatus.RETURN_REQUESTED) {
            return;
        }
        List<ReturnRequest> all = returnRepository.findByOrderIdOrderByIdAsc(order.getId());
        if (all.stream().anyMatch(x -> ReturnFlow.OPEN.contains(x.getStatus()))) {
            return;
        }
        boolean returned = all.stream().anyMatch(x -> x.getType() == ReturnType.RETURN
                && ReturnFlow.BACK_WITH_US.contains(x.getStatus()));
        if (returned) {
            orderService.transition(order, OrderStatus.RETURNED, actor,
                    "Return received: " + changed.getOrderItem().getProductName() + " x" + changed.getQuantity());
        } else {
            orderService.transition(order, OrderStatus.DELIVERED, actor, to == ReturnStatus.REJECTED
                    ? "Return request rejected" : "Exchange received; no return pending");
        }
    }

    private BusinessRuleException orderBlocker(Order order) {
        if (order.getDeliveredAt() == null
                || (order.getStatus() != OrderStatus.DELIVERED && order.getStatus() != OrderStatus.RETURN_REQUESTED)) {
            return new BusinessRuleException(RETURN_NOT_ALLOWED,
                    "Only delivered orders can be returned or exchanged");
        }
        int days = windowDays();
        if (!Instant.now().isBefore(ReturnFlow.windowEnd(order.getDeliveredAt(), days))) {
            return new BusinessRuleException(RETURN_WINDOW_EXPIRED,
                    "The " + days + "-day return window for this order has ended");
        }
        return null;
    }

    private int windowDays() {
        return settings.getInt(SiteSettingKeys.RETURNS_WINDOW_DAYS);
    }

    /** Ordered units minus the units of requests that are not rejected (open, received or closed ones count). */
    private static int returnableQuantity(OrderItem item, List<ReturnRequest> existing) {
        int used = existing.stream()
                .filter(r -> r.getOrderItem().getId().equals(item.getId()) && r.getStatus() != ReturnStatus.REJECTED)
                .mapToInt(ReturnRequest::getQuantity).sum();
        return Math.max(0, item.getQuantity() - used);
    }

    private Order findMine(String orderNumber, long userId) {
        String number = orderNumber == null ? "" : orderNumber.trim();
        return orderRepository.findByOrderNumberAndUserId(number, userId)
                .orElseThrow(() -> new NotFoundException(OrderServiceImpl.ORDER_NOT_FOUND, "Order not found"));
    }

    private ReturnRequest find(long id) {
        return returnRepository.findById(id)
                .orElseThrow(() -> new NotFoundException(RETURN_NOT_FOUND, "Return request not found"));
    }

    private static PageRequest pageable(int page, int size) {
        return PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
    }

    private static String label(ReturnAction action) {
        return switch (action) {
            case APPROVE -> "Approved";
            case REJECT -> "Rejected";
            case MARK_PICKED_UP -> "Picked up";
            case MARK_RECEIVED -> "Received";
            case CLOSE -> "Closed";
        };
    }

    private static String blankToNull(String text) {
        if (text == null) {
            return null;
        }
        String t = text.trim();
        return t.isEmpty() ? null : t;
    }
}
