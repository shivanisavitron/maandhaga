package com.maandhaga.repository;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Refund;
import com.maandhaga.entity.enums.RefundStatus;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

/** Dynamic predicates for the admin refund list; only the filters that are present reach the query. */
final class RefundSpecifications {

    private RefundSpecifications() {
    }

    /** {@code pattern} is a pre-built lower-case LIKE pattern over order number and customer e-mail / name. */
    @SuppressWarnings("unchecked")
    static Specification<Refund> adminSearch(RefundStatus status, Long returnId, String pattern) {
        return (root, query, cb) -> {
            boolean countQuery = query.getResultType() == Long.class || query.getResultType() == long.class;
            Join<Refund, Order> order;
            if (countQuery) {
                order = root.join("order", JoinType.INNER);
            } else {
                order = (Join<Refund, Order>) (Object) root.fetch("order", JoinType.INNER);
                root.fetch("payment", JoinType.INNER);
            }
            List<Predicate> ps = new ArrayList<>(3);
            if (status != null) {
                ps.add(cb.equal(root.get("status"), status));
            }
            if (returnId != null) {
                ps.add(cb.equal(root.get("returnRequest").get("id"), returnId));
            }
            if (pattern != null) {
                ps.add(cb.or(
                        cb.like(cb.lower(order.<String>get("orderNumber")), pattern),
                        cb.like(cb.lower(order.<String>get("customerEmail")), pattern),
                        cb.like(cb.lower(order.<String>get("shipFullName")), pattern)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
