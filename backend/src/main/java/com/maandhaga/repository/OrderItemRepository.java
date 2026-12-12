package com.maandhaga.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.OrderItem;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    List<OrderItem> findByOrderIdOrderByIdAsc(Long orderId);

    List<OrderItem> findByOrderIdIn(Collection<Long> orderIds);

    /** Line of an order that belongs to the given user (ownership-safe, used by returns and reviews). */
    @Query("select oi from OrderItem oi where oi.id = :itemId and oi.order.user.id = :userId")
    java.util.Optional<OrderItem> findByIdAndOrderUserId(@Param("itemId") Long itemId, @Param("userId") Long userId);

    /**
     * Lines of the given product the user has purchased AND received (their order has a delivered_at), newest
     * first. Used to decide whether a user may review a product (verified purchaser) and to link the review.
     */
    @EntityGraph(attributePaths = "order")
    @Query("select oi from OrderItem oi where oi.order.user.id = :userId and oi.product.id = :productId "
            + "and oi.order.deliveredAt is not null order by oi.order.deliveredAt desc, oi.id desc")
    List<OrderItem> findReceivedByUserAndProduct(@Param("userId") Long userId, @Param("productId") Long productId,
            Pageable pageable);

    @Query("select count(oi) from OrderItem oi where oi.order.user.id = :userId and oi.product.id = :productId "
            + "and oi.order.deliveredAt is not null")
    long countReceivedByUserAndProduct(@Param("userId") Long userId, @Param("productId") Long productId);

    /** True when the user purchased and received the product at least once. */
    default boolean hasUserReceivedProduct(Long userId, Long productId) {
        return countReceivedByUserAndProduct(userId, productId) > 0;
    }

    /** Units sold per product (excluding the given order statuses), e.g. for best-seller maintenance. */
    @Query("select coalesce(sum(oi.quantity), 0) from OrderItem oi where oi.product.id = :productId "
            + "and oi.order.status not in :excludedStatuses")
    long sumSoldQuantity(@Param("productId") Long productId,
            @Param("excludedStatuses") Collection<com.maandhaga.entity.enums.OrderStatus> excludedStatuses);
}
