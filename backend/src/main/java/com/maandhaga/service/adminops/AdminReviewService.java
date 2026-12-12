package com.maandhaga.service.adminops;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminReviewDto;
import com.maandhaga.entity.Review;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.AdminReviewRepository;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.service.ReviewService;

/**
 * Review moderation. After every status change or delete it calls the catalog's
 * {@link ReviewService#recomputeProductRating(Long)}, which uses a bulk update that CLEARS the persistence context, so
 * the DTO is built from the already loaded entity before that call and nothing lazy is touched afterwards.
 */
@Service
public class AdminReviewService {

    private final ReviewRepository reviews;
    private final AdminReviewRepository details;
    private final ReviewService reviewService;

    public AdminReviewService(ReviewRepository reviews, AdminReviewRepository details, ReviewService reviewService) {
        this.reviews = reviews;
        this.details = details;
        this.reviewService = reviewService;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminReviewDto> list(ReviewStatus status, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), AdminCustomerService.clampSize(size),
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<Review> result = status == null ? reviews.findAllBy(pageable) : reviews.findByStatus(status, pageable);
        return PageResponse.of(result, AdminReviewService::toDto);
    }

    @Transactional
    public AdminReviewDto moderate(long id, ReviewStatus target) {
        if (target != ReviewStatus.APPROVED && target != ReviewStatus.REJECTED) {
            throw new BadRequestException("INVALID_REVIEW_STATUS", "status must be APPROVED or REJECTED");
        }
        Review review = load(id);
        Long productId = review.getProduct().getId();
        if (review.getStatus() != target) {
            review.setStatus(target);
            review = reviews.saveAndFlush(review);
        }
        AdminReviewDto dto = toDto(review);
        reviewService.recomputeProductRating(productId);
        return dto;
    }

    @Transactional
    public void delete(long id) {
        Review review = load(id);
        Long productId = review.getProduct().getId();
        reviews.delete(review);
        reviews.flush();
        reviewService.recomputeProductRating(productId);
    }

    private Review load(long id) {
        return details.findWithDetailsById(id)
                .orElseThrow(() -> new NotFoundException("REVIEW_NOT_FOUND", "Review not found"));
    }

    private static AdminReviewDto toDto(Review r) {
        return new AdminReviewDto(r.getId(), r.getRating(), r.getTitle(), r.getBody(), r.getStatus(),
                r.getOrderItem() != null, r.getCreatedAt(), r.getUpdatedAt(),
                new AdminReviewDto.ProductInfo(r.getProduct().getId(), r.getProduct().getName(),
                        r.getProduct().getSlug()),
                new AdminReviewDto.ReviewerInfo(r.getUser().getId(), r.getUser().getName(), r.getUser().getEmail()));
    }
}
