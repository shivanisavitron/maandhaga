package com.maandhaga.entity;

import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.entity.enums.ReturnType;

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

/** Table {@code returns} (a return or exchange request for one order line). */
@Getter
@Setter
@Entity
@Table(name = "returns")
public class ReturnRequest extends AuditedEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_item_id", nullable = false)
    private OrderItem orderItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 10)
    private ReturnType type = ReturnType.RETURN;

    @Column(name = "quantity", nullable = false)
    private int quantity = 1;

    @Column(name = "reason", nullable = false)
    private String reason;

    @Column(name = "comments", length = 1000)
    private String comments;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ReturnStatus status = ReturnStatus.REQUESTED;

    @Column(name = "admin_note", length = 1000)
    private String adminNote;
}
