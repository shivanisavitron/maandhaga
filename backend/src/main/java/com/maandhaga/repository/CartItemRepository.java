package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.CartItem;

public interface CartItemRepository extends JpaRepository<CartItem, Long> {

    /** Items with variant, size, colour and product loaded, oldest first. */
    @EntityGraph(attributePaths = {"variant", "variant.product", "variant.size", "variant.color"})
    List<CartItem> findByCartIdOrderByIdAsc(Long cartId);

    Optional<CartItem> findByCartIdAndVariantId(Long cartId, Long variantId);

    /** Ownership-safe lookup used by PATCH/DELETE cart/items/{itemId}. */
    @EntityGraph(attributePaths = {"cart"})
    Optional<CartItem> findByIdAndCartUserId(Long id, Long userId);

    long countByCartId(Long cartId);

    @Query("select coalesce(sum(ci.quantity), 0) from CartItem ci where ci.cart.id = :cartId")
    long sumQuantityByCartId(@Param("cartId") Long cartId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CartItem ci where ci.cart.id = :cartId")
    int deleteByCartId(@Param("cartId") Long cartId);
}
