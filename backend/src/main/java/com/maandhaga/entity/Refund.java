package com.maandhaga.entity;

import java.math.BigDecimal;
import java.time.Instant;

import com.maandhaga.entity.enums.RefundStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** For COD orders the refund is an offline payout and provider_refund_id stays null. */
@Getter
@Setter
@Entity
@Table(name = "refunds")
public class Refund extends AuditedEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "payment_id", nullable = false)
    private Payment payment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "return_id")
    private ReturnRequest returnRequest;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private RefundStatus status = RefundStatus.REQUESTED;

    @Column(name = "provider_refund_id", unique = true, length = 100)
    private String providerRefundId;

    @Column(name = "reason", length = 500)
    private String reason;

    @Column(name = "processed_at")
    private Instant processedAt;

    @Column(name = "actor_user_id")
    private Long actorUserId;
}
