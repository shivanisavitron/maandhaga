package com.maandhaga.service;

import com.maandhaga.dto.request.ReviewRequest;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReviewDto;

public interface ReviewService {

    /** APPROVED reviews of an ACTIVE product (by slug), newest first. */
    PageResponse<ReviewDto> listApproved(String slug, int page, int size);

    /**
     * The signed-in user reviews a product. Rules: the product must be ACTIVE (404), the user must have a DELIVERED
     * order containing it (422 NOT_VERIFIED_PURCHASER), one review per user and product (409
     * REVIEW_ALREADY_EXISTS). The review is stored as PENDING until an admin approves it.
     */
    ReviewDto submit(Long productId, ReviewRequest request);

    /**
     * Recomputes products.avg_rating (2 decimals, HALF_UP) and review_count from the APPROVED reviews of the
     * product. Called by the moderation flow after a review changes status or is deleted.
     */
    void recomputeProductRating(Long productId);
}
