package com.maandhaga.dto.response.adminops;

import java.time.Instant;

import com.maandhaga.entity.enums.ReviewStatus;

public record AdminReviewDto(
        Long id,
        int rating,
        String title,
        String body,
        ReviewStatus status,
        boolean verifiedPurchase,
        Instant createdAt,
        Instant updatedAt,
        ProductInfo product,
        ReviewerInfo reviewer) {

    public record ProductInfo(Long id, String name, String slug) {
    }

    public record ReviewerInfo(Long id, String name, String email) {
    }
}
