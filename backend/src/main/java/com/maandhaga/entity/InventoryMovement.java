package com.maandhaga.entity;

import com.maandhaga.entity.enums.InventoryMovementType;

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

/** Append-only ledger row. quantity is the number of units moved (signed for ADJUST). */
@Getter
@Setter
@Entity
@Table(name = "inventory_movements")
public class InventoryMovement extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "variant_id", nullable = false)
    private ProductVariant variant;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 20)
    private InventoryMovementType type;

    @Column(name = "quantity", nullable = false)
    private int quantity;

    @Column(name = "reference", length = 100)
    private String reference;

    @Column(name = "note")
    private String note;

    /** Plain id (FK to users, ON DELETE SET NULL); not an association to keep ledger writes cheap. */
    @Column(name = "actor_user_id")
    private Long actorUserId;
}
