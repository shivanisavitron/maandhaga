package com.maandhaga.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.repository.OrderRepository;

/**
 * Expires unpaid ONLINE orders: a PENDING_PAYMENT order older than {@code maandhaga.orders.pending-payment-timeout-minutes}
 * (default 15) becomes EXPIRED and its reserved stock goes back on sale. While online payments are disabled no order
 * is ever PENDING_PAYMENT, so every run is a cheap no-op. Each order is expired in its own transaction
 * ({@link OrderService#expirePending}), so one failure does not block the rest.
 */
@Component
public class OrderExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(OrderExpiryScheduler.class);

    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final Duration timeout;

    public OrderExpiryScheduler(OrderRepository orderRepository, OrderService orderService,
            @Value("${maandhaga.orders.pending-payment-timeout-minutes:15}") long timeoutMinutes) {
        this.orderRepository = orderRepository;
        this.orderService = orderService;
        this.timeout = Duration.ofMinutes(Math.max(1, timeoutMinutes));
    }

    @Scheduled(initialDelayString = "${maandhaga.orders.expiry-initial-delay-ms:60000}",
            fixedDelayString = "${maandhaga.orders.expiry-interval-ms:60000}")
    public void scheduledRun() {
        try {
            int expired = expireStale();
            if (expired > 0) {
                log.info("Expired {} unpaid order(s)", expired);
            }
        } catch (RuntimeException e) {
            log.warn("Order expiry run failed: {}", e.toString());
        }
    }

    /** Expires every PENDING_PAYMENT order placed before now minus the timeout; returns how many were expired. */
    public int expireStale() {
        return expireStale(Instant.now().minus(timeout));
    }

    /** Same with an explicit cutoff (orders placed strictly before it expire). */
    public int expireStale(Instant cutoff) {
        List<Order> stale = orderRepository.findByStatusAndPlacedAtBefore(OrderStatus.PENDING_PAYMENT, cutoff);
        int count = 0;
        for (Order o : stale) {
            try {
                if (orderService.expirePending(o.getId())) {
                    count++;
                }
            } catch (RuntimeException e) {
                log.warn("Could not expire order {}: {}", o.getOrderNumber(), e.toString());
            }
        }
        return count;
    }
}
