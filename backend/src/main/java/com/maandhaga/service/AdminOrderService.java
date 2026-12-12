package com.maandhaga.service;

import java.time.LocalDate;

import com.maandhaga.dto.request.ShipmentRequest;
import com.maandhaga.dto.response.AdminOrderDto;
import com.maandhaga.dto.response.AdminOrderListItemDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.OrderStatus;

/**
 * Order management for staff (ADMIN and SUPER_ADMIN). The acting user is {@code CurrentUser.requireId()} and is
 * recorded in the status history. Every action returns the refreshed admin order detail.
 */
public interface AdminOrderService {

    /**
     * @param q      matches order number, customer e-mail, shipping name or phone (case-insensitive, contains)
     * @param status optional status filter
     * @param from   optional first day (Asia/Kolkata calendar day, inclusive)
     * @param to     optional last day (Asia/Kolkata calendar day, inclusive)
     * @param size   clamped to 1..100
     */
    PageResponse<AdminOrderListItemDto> list(String q, OrderStatus status, LocalDate from, LocalDate to, int page,
            int size);

    /** @throws com.maandhaga.exception.NotFoundException ORDER_NOT_FOUND */
    AdminOrderDto get(long id);

    /**
     * Sets the status through {@link OrderStatusMachine}. Settable: CONFIRMED, PROCESSING, OUT_FOR_DELIVERY,
     * DELIVERED and CANCELLED (which cancels with restock, needs a note as the reason). SHIPPED must use
     * {@link #ship} (SHIPMENT_REQUIRED); the other statuses are owned by other flows (STATUS_NOT_SETTABLE).
     */
    AdminOrderDto updateStatus(long id, OrderStatus status, String note);

    /** Confirms a cash-on-delivery order: PLACED to CONFIRMED. A non-COD order is 422 NOT_A_COD_ORDER. */
    AdminOrderDto confirmCod(long id, String note);

    /** Creates the shipment and moves the order to SHIPPED (only from PROCESSING). */
    AdminOrderDto ship(long id, ShipmentRequest request);

    /** Cancels before SHIPPED (stock restocked, coupon use given back); a reason is required. */
    AdminOrderDto cancel(long id, String reason);
}
