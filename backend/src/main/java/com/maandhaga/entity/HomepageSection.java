package com.maandhaga.entity;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** Keys: categories, new_arrivals, best_sellers, collections, festive, testimonials, newsletter. */
@Getter
@Setter
@Entity
@Table(name = "homepage_sections")
public class HomepageSection extends AuditedEntity {

    @Column(name = "section_key", nullable = false, unique = true, length = 50)
    private String sectionKey;

    @Column(name = "title", length = 200)
    private String title;

    @Column(name = "subtitle", length = 300)
    private String subtitle;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "visible", nullable = false)
    private boolean visible = true;

    /** Section specific options as JSON text (PostgreSQL jsonb column), e.g. {"limit":8}. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "config", columnDefinition = "jsonb")
    private String config;
}
