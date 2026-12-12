package com.maandhaga.entity;

import java.time.Instant;

import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.TextPosition;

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
@Table(name = "banners")
public class Banner extends AuditedEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "placement", nullable = false, length = 20)
    private BannerPlacement placement;

    @Column(name = "title", length = 200)
    private String title;

    @Column(name = "subtitle", length = 300)
    private String subtitle;

    @Column(name = "cta1_label", length = 60)
    private String cta1Label;

    @Column(name = "cta1_url", length = 500)
    private String cta1Url;

    @Column(name = "cta2_label", length = 60)
    private String cta2Label;

    @Column(name = "cta2_url", length = 500)
    private String cta2Url;

    @Column(name = "image_url", nullable = false, length = 500)
    private String imageUrl;

    @Column(name = "mobile_image_url", length = 500)
    private String mobileImageUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "text_position", nullable = false, length = 20)
    private TextPosition textPosition = TextPosition.LEFT;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "starts_at")
    private Instant startsAt;

    @Column(name = "ends_at")
    private Instant endsAt;
}
