package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;

import com.maandhaga.entity.Review;

/** Admin-ops lookup that loads reviewer and product together (listing reuses {@link ReviewRepository}). */
public interface AdminReviewRepository extends Repository<Review, Long> {

    @EntityGraph(attributePaths = {"user", "product"})
    Optional<Review> findWithDetailsById(Long id);
}
