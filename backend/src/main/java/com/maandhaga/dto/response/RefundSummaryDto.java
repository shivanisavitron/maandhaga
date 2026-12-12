package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.RefundStatus;

/** The refund of a return as the customer / the return screen sees it. */
public record RefundSummaryDto(Long id, BigDecimal amount, RefundStatus status, Instant processedAt) {
}
