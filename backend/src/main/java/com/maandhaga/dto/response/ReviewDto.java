package com.maandhaga.dto.response;

import java.time.Instant;

/** A product review. reviewerName is a display name only (first name + last initial), never an e-mail. */
public record ReviewDto(
        Long id,
        int rating,
        String title,
        String body,
        String reviewerName,
        boolean verifiedPurchase,
        String status,
        Instant createdAt) {
}
