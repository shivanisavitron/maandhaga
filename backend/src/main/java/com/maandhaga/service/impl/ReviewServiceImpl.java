package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ReviewRequest;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReviewDto;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.Review;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.ReviewService;

@Service
public class ReviewServiceImpl implements ReviewService {

    private static final int MAX_PAGE_SIZE = 50;

    private final ReviewRepository reviewRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final CatalogLookupRepository lookupRepository;
    private final CatalogMapper mapper;

    public ReviewServiceImpl(ReviewRepository reviewRepository, ProductRepository productRepository,
            UserRepository userRepository, CatalogLookupRepository lookupRepository, CatalogMapper mapper) {
        this.reviewRepository = reviewRepository;
        this.productRepository = productRepository;
        this.userRepository = userRepository;
        this.lookupRepository = lookupRepository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ReviewDto> listApproved(String slug, int page, int size) {
        Product p = productRepository.findBySlug(slug)
                .filter(x -> x.getStatus() == ProductStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
        int pageSize = size <= 0 ? 10 : Math.min(size, MAX_PAGE_SIZE);
        var result = reviewRepository.findByProductIdAndStatus(p.getId(), ReviewStatus.APPROVED,
                PageRequest.of(Math.max(0, page), pageSize,
                        Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
        return PageResponse.of(result, mapper::toReview);
    }

    @Override
    @Transactional
    public ReviewDto submit(Long productId, ReviewRequest request) {
        long userId = CurrentUser.requireId();
        Product product = productRepository.findById(productId)
                .filter(x -> x.getStatus() == ProductStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
        List<OrderItem> delivered = lookupRepository.findDeliveredLines(userId, productId, PageRequest.of(0, 1));
        if (delivered.isEmpty()) {
            throw new BusinessRuleException("NOT_VERIFIED_PURCHASER",
                    "Only customers who received this product can review it");
        }
        if (reviewRepository.existsByUserIdAndProductId(userId, productId)) {
            throw new ConflictException("REVIEW_ALREADY_EXISTS", "You have already reviewed this product");
        }
        Review review = new Review();
        review.setProduct(product);
        review.setUser(userRepository.getReferenceById(userId));
        review.setOrderItem(delivered.get(0));
        review.setRating(request.rating());
        review.setTitle(blankToNull(request.title()));
        review.setBody(blankToNull(request.body()));
        review.setStatus(ReviewStatus.PENDING);
        try {
            review = reviewRepository.saveAndFlush(review);
        } catch (DataIntegrityViolationException e) {
            // unique (user, product) lost a race with a parallel submit
            throw new ConflictException("REVIEW_ALREADY_EXISTS", "You have already reviewed this product");
        }
        Review saved = reviewRepository.findById(review.getId()).orElseThrow();
        return mapper.toReview(saved);
    }

    @Override
    @Transactional
    public void recomputeProductRating(Long productId) {
        ReviewRepository.RatingStats stats = reviewRepository.ratingStats(productId, ReviewStatus.APPROVED);
        long total = stats == null || stats.getTotal() == null ? 0 : stats.getTotal();
        BigDecimal avg = BigDecimal.ZERO.setScale(2);
        if (total > 0 && stats.getAverageRating() != null) {
            avg = BigDecimal.valueOf(stats.getAverageRating()).setScale(2, RoundingMode.HALF_UP);
        }
        productRepository.updateRatingStats(productId, avg, (int) total);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
