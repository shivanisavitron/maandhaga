package com.maandhaga.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.OrderStatusHistory;

public interface OrderStatusHistoryRepository extends JpaRepository<OrderStatusHistory, Long> {

    /** Oldest first (timeline order). */
    List<OrderStatusHistory> findByOrderIdOrderByCreatedAtAscIdAsc(Long orderId);
}
