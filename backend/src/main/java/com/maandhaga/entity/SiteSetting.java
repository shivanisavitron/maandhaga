package com.maandhaga.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** Key/value business setting. Scalars are stored raw ("1999", "true"); structured values as JSON text. */
@Getter
@Setter
@Entity
@Table(name = "site_settings")
public class SiteSetting extends AuditedEntity {

    @Column(name = "setting_key", nullable = false, unique = true, length = 120)
    private String settingKey;

    @Column(name = "setting_value", columnDefinition = "text")
    private String settingValue;

    @Column(name = "setting_group", nullable = false, length = 60)
    private String settingGroup;
}
