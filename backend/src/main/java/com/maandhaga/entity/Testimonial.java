package com.maandhaga.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "testimonials")
public class Testimonial extends AuditedEntity {

    @Column(name = "customer_name", nullable = false, length = 120)
    private String customerName;

    @Column(name = "location", length = 120)
    private String location;

    @Column(name = "quote", nullable = false, length = 1000)
    private String quote;

    /** 1..5 (DB CHECK). */
    @Column(name = "rating", nullable = false)
    private int rating = 5;

    @Column(name = "avatar_url", length = 500)
    private String avatarUrl;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "active", nullable = false)
    private boolean active = true;
}
