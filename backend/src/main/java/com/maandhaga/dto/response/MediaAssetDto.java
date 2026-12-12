package com.maandhaga.dto.response;

import java.time.Instant;

public record MediaAssetDto(
        Long id,
        String url,
        String storage,
        String originalFilename,
        String contentType,
        Long sizeBytes,
        Integer width,
        Integer height,
        String altText,
        Instant createdAt) {
}
