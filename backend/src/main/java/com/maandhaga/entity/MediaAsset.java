package com.maandhaga.entity;

import com.maandhaga.entity.enums.MediaStorage;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "media_assets")
public class MediaAsset extends AuditedEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "storage", nullable = false, length = 20)
    private MediaStorage storage = MediaStorage.LOCAL;

    /** Cloudinary public id, or the stored file name for LOCAL assets. */
    @Column(name = "public_id")
    private String publicId;

    @Column(name = "url", nullable = false, length = 500)
    private String url;

    @Column(name = "original_filename")
    private String originalFilename;

    @Column(name = "content_type", length = 100)
    private String contentType;

    @Column(name = "size_bytes")
    private Long sizeBytes;

    @Column(name = "width")
    private Integer width;

    @Column(name = "height")
    private Integer height;

    @Column(name = "alt_text")
    private String altText;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "uploaded_by")
    private User uploadedBy;
}
