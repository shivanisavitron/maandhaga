package com.maandhaga.entity;

import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.LastModifiedBy;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import lombok.Getter;
import lombok.Setter;

/**
 * {@link BaseEntity} plus the acting user id (created_by / updated_by). Filled by JPA auditing from
 * the authenticated principal; NULL for system/seed rows. Deliberately not a foreign key.
 */
@Getter
@Setter
@MappedSuperclass
public abstract class AuditedEntity extends BaseEntity {

    @CreatedBy
    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    @LastModifiedBy
    @Column(name = "updated_by")
    private Long updatedBy;
}
