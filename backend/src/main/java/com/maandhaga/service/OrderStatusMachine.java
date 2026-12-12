package com.maandhaga.service;

import static com.maandhaga.entity.enums.OrderStatus.CANCELLED;
import static com.maandhaga.entity.enums.OrderStatus.CONFIRMED;
import static com.maandhaga.entity.enums.OrderStatus.DELIVERED;
import static com.maandhaga.entity.enums.OrderStatus.EXPIRED;
import static com.maandhaga.entity.enums.OrderStatus.OUT_FOR_DELIVERY;
import static com.maandhaga.entity.enums.OrderStatus.PAYMENT_FAILED;
import static com.maandhaga.entity.enums.OrderStatus.PENDING_PAYMENT;
import static com.maandhaga.entity.enums.OrderStatus.PLACED;
import static com.maandhaga.entity.enums.OrderStatus.PROCESSING;
import static com.maandhaga.entity.enums.OrderStatus.REFUNDED;
import static com.maandhaga.entity.enums.OrderStatus.RETURNED;
import static com.maandhaga.entity.enums.OrderStatus.RETURN_REQUESTED;
import static com.maandhaga.entity.enums.OrderStatus.SHIPPED;

import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.exception.BusinessRuleException;

/**
 * The single place that knows which order status changes are legal (PLAN section 7). Stateless.
 * <pre>
 * PENDING_PAYMENT -> PLACED | PAYMENT_FAILED | EXPIRED | CANCELLED
 * PLACED          -> CONFIRMED | CANCELLED
 * CONFIRMED       -> PROCESSING | CANCELLED
 * PROCESSING      -> SHIPPED | CANCELLED
 * SHIPPED         -> OUT_FOR_DELIVERY | DELIVERED
 * OUT_FOR_DELIVERY-> DELIVERED
 * DELIVERED       -> RETURN_REQUESTED
 * RETURN_REQUESTED-> RETURNED | DELIVERED   (DELIVERED = the return was rejected)
 * RETURNED        -> REFUNDED
 * CANCELLED, REFUNDED, PAYMENT_FAILED, EXPIRED are terminal
 * </pre>
 */
@Component
public class OrderStatusMachine {

    public static final String INVALID_STATUS_TRANSITION = "INVALID_STATUS_TRANSITION";

    private static final Map<OrderStatus, Set<OrderStatus>> ALLOWED;

    static {
        Map<OrderStatus, Set<OrderStatus>> m = new EnumMap<>(OrderStatus.class);
        m.put(PENDING_PAYMENT, EnumSet.of(PLACED, PAYMENT_FAILED, EXPIRED, CANCELLED));
        m.put(PLACED, EnumSet.of(CONFIRMED, CANCELLED));
        m.put(CONFIRMED, EnumSet.of(PROCESSING, CANCELLED));
        m.put(PROCESSING, EnumSet.of(SHIPPED, CANCELLED));
        m.put(SHIPPED, EnumSet.of(OUT_FOR_DELIVERY, DELIVERED));
        m.put(OUT_FOR_DELIVERY, EnumSet.of(DELIVERED));
        m.put(DELIVERED, EnumSet.of(RETURN_REQUESTED));
        m.put(RETURN_REQUESTED, EnumSet.of(RETURNED, DELIVERED));
        m.put(RETURNED, EnumSet.of(REFUNDED));
        for (OrderStatus s : OrderStatus.values()) {
            m.putIfAbsent(s, EnumSet.noneOf(OrderStatus.class));
        }
        ALLOWED = Collections.unmodifiableMap(m);
    }

    public boolean canTransition(OrderStatus from, OrderStatus to) {
        return from != null && to != null && ALLOWED.get(from).contains(to);
    }

    /** The statuses an order in {@code from} may move to (immutable, possibly empty). */
    public Set<OrderStatus> allowedFrom(OrderStatus from) {
        return from == null ? Set.of() : Collections.unmodifiableSet(ALLOWED.get(from));
    }

    public boolean isTerminal(OrderStatus status) {
        return status != null && ALLOWED.get(status).isEmpty();
    }

    /** @throws BusinessRuleException INVALID_STATUS_TRANSITION (HTTP 422) when the change is not allowed */
    public void assertTransition(OrderStatus from, OrderStatus to) {
        if (!canTransition(from, to)) {
            throw new BusinessRuleException(INVALID_STATUS_TRANSITION,
                    "An order cannot move from " + from + " to " + to);
        }
    }
}
