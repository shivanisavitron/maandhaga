package com.maandhaga.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "product_colors")
public class ProductColor extends AuditedEntity {

    @Column(name = "name", nullable = false, unique = true, length = 60)
    private String name;

    /** Format #RRGGBB. */
    @Column(name = "hex_code", nullable = false, length = 7)
    private String hexCode;
}
