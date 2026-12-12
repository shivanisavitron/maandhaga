package com.maandhaga.repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.OrderStatus;

import jakarta.persistence.criteria.Predicate;

/**
 * Dynamic predicates for the admin order list. They are built only from the filters that are present, so no
 * untyped {@code null} parameter ever reaches PostgreSQL ("could not determine data type of parameter $n", which an
 * {@code (:from is null or ...)} JPQL filter on an Instant triggers).
 */
final class OrderSpecifications {

    private OrderSpecifications() {
    }

    /** All filters optional: status, placed_at in [from, to), and a lower-case LIKE pattern over the text columns. */
    static Specification<Order> adminSearch(String pattern, OrderStatus status, Instant from, Instant to) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>(4);
            if (status != null) {
                ps.add(cb.equal(root.get("status"), status));
            }
            if (from != null) {
                ps.add(cb.greaterThanOrEqualTo(root.<Instant>get("placedAt"), from));
            }
            if (to != null) {
                ps.add(cb.lessThan(root.<Instant>get("placedAt"), to));
            }
            if (pattern != null) {
                ps.add(cb.or(
                        cb.like(cb.lower(root.<String>get("orderNumber")), pattern),
                        cb.like(cb.lower(root.<String>get("customerEmail")), pattern),
                        cb.like(cb.lower(root.<String>get("shipFullName")), pattern),
                        cb.like(root.<String>get("shipPhone"), pattern)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
