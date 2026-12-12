package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Review;
import com.maandhaga.entity.enums.ReviewStatus;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    /** Public reviews of a product (pass status APPROVED), reviewer loaded. */
    @EntityGraph(attributePaths = "user")
    Page<Review> findByProductIdAndStatus(Long productId, ReviewStatus status, Pageable pageable);

    /** Moderation queue / list by status, with reviewer and product loaded. */
    @EntityGraph(attributePaths = {"user", "product"})
    Page<Review> findByStatus(ReviewStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "product"})
    Page<Review> findAllBy(Pageable pageable);

    Optional<Review> findByUserIdAndProductId(Long userId, Long productId);

    boolean existsByUserIdAndProductId(Long userId, Long productId);

    long countByStatus(ReviewStatus status);

    /** Average rating and count of the reviews with the given status (APPROVED for the public aggregate). */
    @Query("select avg(r.rating) as averageRating, count(r) as total from Review r "
            + "where r.product.id = :productId and r.status = :status")
    RatingStats ratingStats(@Param("productId") Long productId, @Param("status") ReviewStatus status);

    interface RatingStats {
        Double getAverageRating();

        Long getTotal();
    }
}
