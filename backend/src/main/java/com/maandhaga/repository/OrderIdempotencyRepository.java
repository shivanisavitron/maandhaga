package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Order;

/**
 * Idempotency keys of POST /checkout (orders task). The {@code orders.idempotency_key} column (migration V500) is
 * deliberately not mapped on the entity, so it is read and written with native PostgreSQL queries here.
 */
public interface OrderIdempotencyRepository extends Repository<Order, Long> {

    /** The order the user already created with this key, if any. */
    @Query(value = "SELECT id FROM orders WHERE user_id = :userId AND idempotency_key = :key", nativeQuery = true)
    Optional<Long> findOrderId(@Param("userId") Long userId, @Param("key") String key);

    /** Stamps the key on a (flushed) order row. */
    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE orders SET idempotency_key = :key WHERE id = :orderId", nativeQuery = true)
    int setKey(@Param("orderId") Long orderId, @Param("key") String key);
}
