package com.maandhaga.repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;

/**
 * Read-only aggregate queries of the admin-ops task (dashboard and customer figures). Everything aggregates in the
 * database; no query loads "all orders". All time parameters are real instants (never null) because PostgreSQL cannot
 * type a null date/time parameter. Native SQL is PostgreSQL SQL.
 */
public interface AdminOpsStatsRepository extends Repository<Order, Long> {

    interface StatusCount {
        OrderStatus getStatus();

        Long getTotal();
    }

    interface SalesTotals {
        /** Null when no order matched. */
        BigDecimal getRevenue();

        Long getOrderCount();
    }

    interface SeriesRow {
        String getPeriod();

        BigDecimal getRevenue();

        Long getCnt();
    }

    interface TopProductRow {
        Long getProductId();

        String getName();

        String getSlug();

        Long getUnits();

        BigDecimal getRevenue();

        String getImageUrl();
    }

    interface CustomerAggregate {
        Long getUserId();

        Long getOrderCount();

        /** Sum of totals of the user's orders in revenue statuses; null when there is none. */
        BigDecimal getLifetimeValue();

        Instant getLastOrderAt();
    }

    interface ItemCountRow {
        Long getOrderId();

        Long getUnits();
    }

    @Query("select o.status as status, count(o) as total from com.maandhaga.entity.Order o group by o.status")
    List<StatusCount> statusCounts();

    @Query("select sum(o.totalAmount) as revenue, count(o) as orderCount from com.maandhaga.entity.Order o "
            + "where o.status in :statuses")
    SalesTotals totals(@Param("statuses") Collection<OrderStatus> statuses);

    @Query("select sum(o.totalAmount) as revenue, count(o) as orderCount from com.maandhaga.entity.Order o "
            + "where o.placedAt >= :from and o.placedAt < :to and o.status in :statuses")
    SalesTotals totalsBetween(@Param("from") Instant from, @Param("to") Instant to,
            @Param("statuses") Collection<OrderStatus> statuses);

    /** Revenue and order count per Indian calendar day (bucket key yyyy-MM-dd) for orders placed in [from, to). */
    @Query(value = "select to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as period, "
            + "sum(o.total_amount) as revenue, count(*) as cnt from orders o "
            + "where o.placed_at >= :from and o.placed_at < :to and o.status in (:statuses) "
            + "group by 1 order by 1", nativeQuery = true)
    List<SeriesRow> dailySeries(@Param("from") Instant from, @Param("to") Instant to,
            @Param("statuses") Collection<String> statuses);

    /** Same per Indian calendar month (bucket key yyyy-MM). */
    @Query(value = "select to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM') as period, "
            + "sum(o.total_amount) as revenue, count(*) as cnt from orders o "
            + "where o.placed_at >= :from and o.placed_at < :to and o.status in (:statuses) "
            + "group by 1 order by 1", nativeQuery = true)
    List<SeriesRow> monthlySeries(@Param("from") Instant from, @Param("to") Instant to,
            @Param("statuses") Collection<String> statuses);

    /** Best sellers by units, then revenue, of orders placed in [from, to) in the given statuses. */
    @Query("select p.id as productId, p.name as name, p.slug as slug, sum(oi.quantity) as units, "
            + "sum(oi.lineTotal) as revenue, max(oi.imageUrl) as imageUrl "
            + "from OrderItem oi join oi.order o join oi.product p "
            + "where o.placedAt >= :from and o.placedAt < :to and o.status in :statuses "
            + "group by p.id, p.name, p.slug "
            + "order by sum(oi.quantity) desc, sum(oi.lineTotal) desc, p.id asc")
    List<TopProductRow> topProducts(@Param("from") Instant from, @Param("to") Instant to,
            @Param("statuses") Collection<OrderStatus> statuses, Pageable pageable);

    /** Active variants whose available stock is at or below their own threshold or the default one. */
    @Query("select count(i) from Inventory i where (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold) "
            + "and i.variant.active = true")
    long countLowStockVariants(@Param("defaultThreshold") int defaultThreshold);

    @Query("select count(distinct i.variant.product.id) from Inventory i "
            + "where (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold) "
            + "and i.variant.active = true")
    long countLowStockProducts(@Param("defaultThreshold") int defaultThreshold);

    /** Newest orders first (the pageable carries only the limit), customer loaded. */
    @EntityGraph(attributePaths = "user")
    @Query("select o from com.maandhaga.entity.Order o order by o.placedAt desc, o.id desc")
    List<Order> recent(Pageable pageable);

    @Query("select o.user.id as userId, count(o) as orderCount, "
            + "sum(case when o.status in :statuses then o.totalAmount end) as lifetimeValue, "
            + "max(o.placedAt) as lastOrderAt from com.maandhaga.entity.Order o "
            + "where o.user.id in :userIds group by o.user.id")
    List<CustomerAggregate> customerAggregates(@Param("userIds") Collection<Long> userIds,
            @Param("statuses") Collection<OrderStatus> statuses);

    Page<Order> findByUserId(Long userId, Pageable pageable);

    Page<Order> findByUserIdAndStatus(Long userId, OrderStatus status, Pageable pageable);

    Optional<Order> findFirstByUserIdOrderByPlacedAtDescIdDesc(Long userId);

    @Query("select oi.order.id as orderId, sum(oi.quantity) as units from OrderItem oi "
            + "where oi.order.id in :orderIds group by oi.order.id")
    List<ItemCountRow> itemCounts(@Param("orderIds") Collection<Long> orderIds);
}
