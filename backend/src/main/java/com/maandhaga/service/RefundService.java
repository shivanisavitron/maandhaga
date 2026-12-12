package com.maandhaga.service;

import com.maandhaga.dto.request.AdminRefundActionRequest;
import com.maandhaga.dto.request.RefundCreateRequest;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.RefundDto;
import com.maandhaga.entity.enums.RefundStatus;

/**
 * Refund workflow {@code REQUESTED -> APPROVED -> PROCESSING -> REFUNDED | FAILED} (a refund may also fail straight
 * from REQUESTED or APPROVED). All writes lock the order row first; the cap
 * {@code amount <= payment amount - every refund of the payment except FAILED} and the one-active-refund-per-return
 * rule are checked under that lock (plus a partial unique index as a safety net), so concurrent requests can never
 * over-refund or refund the same return twice.
 */
public interface RefundService {

    PageResponse<RefundDto> list(RefundStatus status, Long returnId, String q, int page, int size);

    /** @throws com.maandhaga.exception.NotFoundException REFUND_NOT_FOUND */
    RefundDto get(long id);

    /**
     * Opens a refund for a received return or a cancelled prepaid order.
     *
     * @throws com.maandhaga.exception.BusinessRuleException REFUND_NOT_APPLICABLE, RETURN_NOT_RECEIVED,
     *         PAYMENT_NOT_REFUNDABLE, REFUND_EXCEEDS_PAYMENT
     * @throws com.maandhaga.exception.ConflictException REFUND_ALREADY_EXISTS
     * @throws com.maandhaga.exception.BadRequestException REFUND_TARGET_REQUIRED, ORDER_MISMATCH
     */
    RefundDto create(RefundCreateRequest request);

    /**
     * Moves the refund one step ahead and keeps the payment ({@code REFUND_PENDING}, {@code PARTIALLY_REFUNDED},
     * {@code REFUNDED}, or its baseline again when every refund failed) and the order in step; REFUNDED moves a
     * RETURNED order to REFUNDED.
     *
     * @throws com.maandhaga.exception.BusinessRuleException INVALID_REFUND_TRANSITION
     */
    RefundDto update(long id, AdminRefundActionRequest request);
}
