package com.maandhaga.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;

public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {

    Optional<Order> findByOrderNumber(String orderNumber);

    /** Ownership-safe lookup for customers (another user's order number yields empty, i.e. 404). */
    Optional<Order> findByOrderNumberAndUserId(String orderNumber, Long userId);

    boolean existsByOrderNumber(String orderNumber);

    /** Customer order history, newest first (sort comes from the Pageable, default placedAt desc). */
    Page<Order> findByUserId(Long userId, Pageable pageable);

    Page<Order> findByUserIdAndStatus(Long userId, OrderStatus status, Pageable pageable);

    Page<Order> findByStatus(OrderStatus status, Pageable pageable);

    long countByStatus(OrderStatus status);

    long countByUserId(Long userId);

    List<Order> findByStatusAndPlacedAtBefore(OrderStatus status, Instant cutoff);

    @EntityGraph(attributePaths = "user")
    Optional<Order> findWithUserById(Long id);

    /**
     * Added by the orders task: {@code SELECT ... FOR UPDATE} on the order row (requires a transaction). The returned
     * instance may be an already-managed (stale) one, so callers refresh it after locking.
     */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from com.maandhaga.entity.Order o where o.id = :id")
    Optional<Order> lockById(@Param("id") Long id);

    /**
     * Admin order list. All filters are optional (null = ignore): {@code status}, {@code from} (inclusive),
     * {@code to} (exclusive) on placed_at, and {@code pattern}, a pre-built lower-case LIKE pattern matched against
     * order number, customer e-mail, shipping name and phone.
     */
    default Page<Order> searchAdmin(String pattern, OrderStatus status, Instant from, Instant to, Pageable pageable) {
        return findAll(OrderSpecifications.adminSearch(pattern, status, from, to), pageable);
    }

    /** Latest orders for the dashboard. */
    @EntityGraph(attributePaths = "user")
    List<Order> findTop10ByOrderByPlacedAtDesc();

    /** Sum of totals of orders placed in [from, to) whose status is NOT in {@code excluded}. */
    @Query("select coalesce(sum(o.totalAmount), 0) from com.maandhaga.entity.Order o "
            + "where o.placedAt >= :from and o.placedAt < :to and o.status not in :excluded")
    java.math.BigDecimal sumTotalPlacedBetweenExcluding(@Param("from") Instant from, @Param("to") Instant to,
            @Param("excluded") Collection<OrderStatus> excluded);
}
