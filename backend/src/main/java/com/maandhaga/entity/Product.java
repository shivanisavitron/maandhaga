package com.maandhaga.entity;

import java.math.BigDecimal;

import com.maandhaga.entity.enums.ProductStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "products")
public class Product extends AuditedEntity {

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "slug", nullable = false, unique = true, length = 220)
    private String slug;

    @Column(name = "sku_base", nullable = false, unique = true, length = 40)
    private String skuBase;

    @Column(name = "description", columnDefinition = "text")
    private String description;

    @Column(name = "fabric", length = 120)
    private String fabric;

    @Column(name = "care_instructions", columnDefinition = "text")
    private String careInstructions;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "mrp", nullable = false, precision = 12, scale = 2)
    private BigDecimal mrp;

    @Column(name = "sale_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal salePrice;

    @Column(name = "discount_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ProductStatus status = ProductStatus.DRAFT;

    /** Column is_featured. */
    @Column(name = "is_featured", nullable = false)
    private boolean featured;

    /** Column is_festive. */
    @Column(name = "is_festive", nullable = false)
    private boolean festive;

    /** Column is_new_arrival. */
    @Column(name = "is_new_arrival", nullable = false)
    private boolean newArrival;

    @Column(name = "sold_count", nullable = false)
    private int soldCount;

    @Column(name = "avg_rating", nullable = false, precision = 3, scale = 2)
    private BigDecimal avgRating = BigDecimal.ZERO;

    @Column(name = "review_count", nullable = false)
    private int reviewCount;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;
}
