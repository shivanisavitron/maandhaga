package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import com.maandhaga.dto.request.ReviewRequest;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.Review;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.exception.UnauthorizedException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.UserPrincipal;
import com.maandhaga.service.impl.ReviewServiceImpl;

import java.util.Set;

class ReviewServiceTest {

    private ReviewRepository reviewRepository;
    private ProductRepository productRepository;
    private UserRepository userRepository;
    private CatalogLookupRepository lookupRepository;
    private ReviewServiceImpl service;

    @BeforeEach
    void setUp() {
        reviewRepository = mock(ReviewRepository.class);
        productRepository = mock(ProductRepository.class);
        userRepository = mock(UserRepository.class);
        lookupRepository = mock(CatalogLookupRepository.class);
        service = new ReviewServiceImpl(reviewRepository, productRepository, userRepository, lookupRepository,
                new CatalogMapper());
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void signIn(long id) {
        UserPrincipal principal = new UserPrincipal(id, "u" + id + "@maandhaga.test", Set.of("CUSTOMER"));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))));
    }

    private Product activeProduct() {
        Product p = new Product();
        p.setId(5L);
        p.setStatus(ProductStatus.ACTIVE);
        when(productRepository.findById(5L)).thenReturn(Optional.of(p));
        return p;
    }

    private ReviewRepository.RatingStats stats(Double avg, Long total) {
        return new ReviewRepository.RatingStats() {
            @Override
            public Double getAverageRating() {
                return avg;
            }

            @Override
            public Long getTotal() {
                return total;
            }
        };
    }

    @Test
    void recomputeStoresTheRoundedAverageAndCountOfApprovedReviews() {
        when(reviewRepository.ratingStats(5L, ReviewStatus.APPROVED)).thenReturn(stats(4.3333333, 3L));
        service.recomputeProductRating(5L);
        verify(productRepository).updateRatingStats(5L, new BigDecimal("4.33"), 3);

        when(reviewRepository.ratingStats(6L, ReviewStatus.APPROVED)).thenReturn(stats(4.125, 8L));
        service.recomputeProductRating(6L);
        verify(productRepository).updateRatingStats(6L, new BigDecimal("4.13"), 8);
    }

    @Test
    void recomputeResetsToZeroWhenNothingIsApproved() {
        when(reviewRepository.ratingStats(5L, ReviewStatus.APPROVED)).thenReturn(stats(null, 0L));
        service.recomputeProductRating(5L);
        verify(productRepository).updateRatingStats(eq(5L), eq(new BigDecimal("0.00")), eq(0));

        when(reviewRepository.ratingStats(7L, ReviewStatus.APPROVED)).thenReturn(null);
        service.recomputeProductRating(7L);
        verify(productRepository).updateRatingStats(eq(7L), eq(new BigDecimal("0.00")), eq(0));
    }

    @Test
    void submitRequiresASignedInUser() {
        assertThatThrownBy(() -> service.submit(5L, new ReviewRequest(5, "t", "b")))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void submitRequiresAnActiveProduct() {
        signIn(1);
        when(productRepository.findById(404L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.submit(404L, new ReviewRequest(5, null, null)))
                .isInstanceOf(NotFoundException.class);

        Product draft = new Product();
        draft.setId(8L);
        draft.setStatus(ProductStatus.DRAFT);
        when(productRepository.findById(8L)).thenReturn(Optional.of(draft));
        assertThatThrownBy(() -> service.submit(8L, new ReviewRequest(5, null, null)))
                .isInstanceOf(NotFoundException.class);
        verify(reviewRepository, never()).saveAndFlush(any());
    }

    @Test
    void submitRequiresADeliveredPurchase() {
        signIn(1);
        activeProduct();
        when(lookupRepository.findDeliveredLines(eq(1L), eq(5L), any())).thenReturn(List.of());
        assertThatThrownBy(() -> service.submit(5L, new ReviewRequest(5, null, null)))
                .isInstanceOfSatisfying(BusinessRuleException.class,
                        e -> assertThat(e.getCode()).isEqualTo("NOT_VERIFIED_PURCHASER"));
        verify(reviewRepository, never()).saveAndFlush(any());
    }

    @Test
    void submitRejectsASecondReview() {
        signIn(1);
        activeProduct();
        when(lookupRepository.findDeliveredLines(eq(1L), eq(5L), any())).thenReturn(List.of(new OrderItem()));
        when(reviewRepository.existsByUserIdAndProductId(1L, 5L)).thenReturn(true);
        assertThatThrownBy(() -> service.submit(5L, new ReviewRequest(4, null, null)))
                .isInstanceOfSatisfying(ConflictException.class,
                        e -> assertThat(e.getCode()).isEqualTo("REVIEW_ALREADY_EXISTS"));
        verify(reviewRepository, never()).saveAndFlush(any());
    }

    @Test
    void submitStoresAPendingReviewLinkedToTheDeliveredLine() {
        signIn(1);
        Product p = activeProduct();
        OrderItem line = new OrderItem();
        line.setId(77L);
        User user = new User();
        user.setId(1L);
        user.setName("Priya Sharma");
        when(lookupRepository.findDeliveredLines(eq(1L), eq(5L), any())).thenReturn(List.of(line));
        when(userRepository.getReferenceById(1L)).thenReturn(user);
        when(reviewRepository.saveAndFlush(any(Review.class))).thenAnswer(inv -> {
            Review r = inv.getArgument(0);
            r.setId(900L);
            return r;
        });
        when(reviewRepository.findById(900L)).thenAnswer(inv -> Optional.of(savedReview(p, user, line)));

        var dto = service.submit(5L, new ReviewRequest(5, "  Lovely ", "   "));

        org.mockito.ArgumentCaptor<Review> captor = org.mockito.ArgumentCaptor.forClass(Review.class);
        verify(reviewRepository).saveAndFlush(captor.capture());
        Review stored = captor.getValue();
        assertThat(stored.getStatus()).isEqualTo(ReviewStatus.PENDING);
        assertThat(stored.getRating()).isEqualTo(5);
        assertThat(stored.getTitle()).isEqualTo("Lovely");
        assertThat(stored.getBody()).as("blank body is stored as null").isNull();
        assertThat(stored.getOrderItem()).isSameAs(line);
        assertThat(dto.status()).isEqualTo("PENDING");
        assertThat(dto.reviewerName()).isEqualTo("Priya S.");
        assertThat(dto.verifiedPurchase()).isTrue();
        verify(productRepository, never()).updateRatingStats(any(), any(), anyInt());
    }

    private Review savedReview(Product p, User user, OrderItem line) {
        Review r = new Review();
        r.setId(900L);
        r.setProduct(p);
        r.setUser(user);
        r.setOrderItem(line);
        r.setRating(5);
        r.setTitle("Lovely");
        r.setStatus(ReviewStatus.PENDING);
        return r;
    }
}
