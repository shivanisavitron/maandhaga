package com.maandhaga.entity;

import com.maandhaga.entity.enums.MenuGroup;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "menu_items")
public class MenuItem extends AuditedEntity {

    /** Column "menu". */
    @Enumerated(EnumType.STRING)
    @Column(name = "menu", nullable = false, length = 20)
    private MenuGroup menu;

    @Column(name = "label", nullable = false, length = 100)
    private String label;

    @Column(name = "url", nullable = false, length = 500)
    private String url;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "open_in_new_tab", nullable = false)
    private boolean openInNewTab;
}
