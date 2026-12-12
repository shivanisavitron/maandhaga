package com.maandhaga.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "product_sizes")
public class ProductSize extends AuditedEntity {

    @Column(name = "label", nullable = false, unique = true, length = 20)
    private String label;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;
}
