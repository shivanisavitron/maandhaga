package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.Cart;

public interface CartRepository extends JpaRepository<Cart, Long> {

    Optional<Cart> findByUserId(Long userId);

    /** Cart with its coupon loaded. */
    @EntityGraph(attributePaths = "coupon")
    Optional<Cart> findWithCouponByUserId(Long userId);
}
