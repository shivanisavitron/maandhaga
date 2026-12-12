package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.WishlistItem;

public interface WishlistItemRepository extends JpaRepository<WishlistItem, Long> {

    /** Newest first, with the product (and its category) loaded. */
    @EntityGraph(attributePaths = {"product", "product.category"})
    List<WishlistItem> findByWishlistIdOrderByCreatedAtDescIdDesc(Long wishlistId);

    Optional<WishlistItem> findByWishlistIdAndProductId(Long wishlistId, Long productId);

    boolean existsByWishlistIdAndProductId(Long wishlistId, Long productId);

    long countByWishlistId(Long wishlistId);

    @Query("select wi.product.id from WishlistItem wi where wi.wishlist.id = :wishlistId")
    List<Long> findProductIdsByWishlistId(@Param("wishlistId") Long wishlistId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from WishlistItem wi where wi.wishlist.id = :wishlistId and wi.product.id = :productId")
    int deleteByWishlistIdAndProductId(@Param("wishlistId") Long wishlistId, @Param("productId") Long productId);
}
