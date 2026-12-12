package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.ReturnCreateRequest;
import com.maandhaga.dto.response.AdminReturnDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReturnDto;
import com.maandhaga.dto.response.ReturnOptionsDto;
import com.maandhaga.dto.response.ReturnReasonDto;
import com.maandhaga.entity.enums.ReturnStatus;

/**
 * Returns and exchanges. Customers only ever reach their own orders and requests (another user's order number or
 * return id is a 404, never a 403). Every write locks the order row first ({@code OrderService.lock}) and only then
 * reads the quantities and statuses it decides on, so two racing requests (a duplicate submit, two admins) are
 * serialised and the second one sees the first one's result.
 *
 * <p>Order status while returns exist (the order moves only through {@code OrderStatusMachine}):
 * <ul>
 *   <li>the first request moves a DELIVERED order to RETURN_REQUESTED (further lines may still be requested while it
 *       is RETURN_REQUESTED, inside the window);</li>
 *   <li>once no request of the order is open any more (REQUESTED, APPROVED or PICKED_UP) the order leaves
 *       RETURN_REQUESTED: to RETURNED when at least one RETURN-type request was received, otherwise back to
 *       DELIVERED (everything was rejected, or only exchanges were received);</li>
 *   <li>RETURNED becomes REFUNDED through {@link RefundService} when every received RETURN request has a refunded
 *       refund.</li>
 * </ul>
 */
public interface ReturnService {

    /** The fixed list of return reasons. */
    List<ReturnReasonDto> reasons();

    /**
     * Files a return/exchange request for one line of the user's own order.
     *
     * @throws com.maandhaga.exception.NotFoundException ORDER_NOT_FOUND, ORDER_ITEM_NOT_FOUND
     * @throws com.maandhaga.exception.BusinessRuleException RETURN_NOT_ALLOWED, RETURN_WINDOW_EXPIRED,
     *         RETURN_QUANTITY_EXCEEDED
     * @throws com.maandhaga.exception.ConflictException RETURN_ALREADY_OPEN
     * @throws com.maandhaga.exception.BadRequestException COMMENTS_REQUIRED (reason OTHER without comments)
     */
    ReturnDto create(String orderNumber, ReturnCreateRequest request);

    /** What can still be returned from the user's own order, and until when. */
    ReturnOptionsDto options(String orderNumber);

    /** The signed-in user's requests, newest first. {@code size} is clamped to 1..100. */
    PageResponse<ReturnDto> listMine(int page, int size);

    /** @throws com.maandhaga.exception.NotFoundException RETURN_NOT_FOUND (also for other people's requests) */
    ReturnDto getMine(long id);

    PageResponse<AdminReturnDto> adminList(ReturnStatus status, String q, int page, int size);

    AdminReturnDto adminGet(long id);

    /**
     * Applies an admin action after checking the allowed transition (422 INVALID_RETURN_TRANSITION). REJECT needs a
     * note (400 REASON_REQUIRED). {@code restock} (MARK_RECEIVED only) puts the returned units back on the shelf
     * through {@code InventoryService.restock}. The customer is e-mailed after commit.
     */
    AdminReturnDto adminAct(long id, ReturnAction action, String note, boolean restock);
}
