package com.maandhaga.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

/** One row per variant. available = onHand - reserved. DB CHECK: 0 <= reserved <= onHand. */
@Getter
@Setter
@Entity
@Table(name = "inventory")
public class Inventory extends AuditedEntity {

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "variant_id", nullable = false, unique = true)
    private ProductVariant variant;

    @Column(name = "on_hand", nullable = false)
    private int onHand;

    @Column(name = "reserved", nullable = false)
    private int reserved;

    /** Overrides the global inventory.lowStockThreshold setting when not null. */
    @Column(name = "low_stock_threshold")
    private Integer lowStockThreshold;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    public int available() {
        return onHand - reserved;
    }
}
