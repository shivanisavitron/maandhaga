package com.maandhaga.service;

import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.dto.response.OrderSummaryDto;
import com.maandhaga.dto.response.OrderTrackingDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;

/**
 * Orders after checkout: the customer's own views, cancellation, and the status transitions shared with other tasks
 * (admin screens, returns). A customer only ever reaches their own orders: another user's order number is a
 * 404 {@code ORDER_NOT_FOUND}, never a 403.
 * <p>Every method that changes an order locks its row ({@code SELECT ... FOR UPDATE}) and re-reads it first. Two
 * concurrent writers on the same order are NOT queued: when the caller already loaded the order in the same
 * transaction, the racing writer fails with an optimistic-lock error (HTTP 409 {@code CONCURRENT_UPDATE}) and rolls
 * back, so stock is never restocked twice and a transition never applies twice.
 */
public interface OrderService {

    /** The signed-in user's orders, newest first. {@code size} is clamped to 1..100. */
    PageResponse<OrderSummaryDto> listMine(int page, int size);

    /** @throws com.maandhaga.exception.NotFoundException ORDER_NOT_FOUND (also for other people's orders) */
    OrderDto getMine(String orderNumber);

    OrderTrackingDto trackingMine(String orderNumber);

    /**
     * Customer cancellation of their own order (allowed while the status is within
     * {@code cancellation.customerAllowedUntil}); stock and coupon are given back. {@code reason} is optional.
     */
    OrderDto cancelMine(String orderNumber, String reason);

    /**
     * Cancels an order: validates the actor, locks and re-reads the order, restocks inventory (or releases the
     * reservation of an unpaid online order), gives the coupon use back, opens a refund request for an
     * online-captured payment, sets CANCELLED / cancelledAt / cancelReason, writes the history row and e-mails the
     * customer after commit. Must run in a transaction (it joins the caller's).
     *
     * @param actorUserId the acting user (stored in the history), may be null for system actions
     * @param isAdmin     true bypasses the customer cancellation window; the status machine still applies
     *                    (admins cannot cancel from SHIPPED onwards)
     * @return the locked, updated order instance
     * @throws com.maandhaga.exception.BusinessRuleException CANCELLATION_NOT_ALLOWED (customer outside the window)
     *         or INVALID_STATUS_TRANSITION
     */
    Order cancel(Order order, Long actorUserId, String reason, boolean isAdmin);

    /**
     * Moves the order to {@code to} through {@link OrderStatusMachine}: sets the matching timestamp (confirmedAt,
     * shippedAt, deliveredAt), marks COD payments collected on DELIVERED, updates the shipment on
     * OUT_FOR_DELIVERY / DELIVERED, writes the history row and e-mails the customer for the customer-visible
     * statuses. CANCELLED is delegated to {@link #cancel}. Locks and re-reads the order.
     *
     * @param trackingUrl optional, only used in the e-mail
     * @return the locked, updated order instance
     * @throws com.maandhaga.exception.BusinessRuleException INVALID_STATUS_TRANSITION
     */
    Order transition(Order order, OrderStatus to, Long actorUserId, String note, String trackingUrl);

    /** Same as {@link #transition(Order, OrderStatus, Long, String, String)} without a tracking link. */
    default Order transition(Order order, OrderStatus to, Long actorUserId, String note) {
        return transition(order, to, actorUserId, note, null);
    }

    /** Appends one {@code order_status_history} row (from may be null for the initial status). */
    void recordHistory(Order order, OrderStatus from, OrderStatus to, String note, Long actorUserId);

    /** Locks the order row and returns a freshly read instance. */
    Order lock(long orderId);

    /**
     * Expires one unpaid ONLINE order (PENDING_PAYMENT to EXPIRED): releases its reserved stock and coupon use and
     * marks the payment failed. Returns false (and does nothing) when the order is no longer PENDING_PAYMENT.
     */
    boolean expirePending(long orderId);
}
