package com.maandhaga.repository;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.ReturnRequest;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.ReturnStatus;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

/** Dynamic predicates for the admin return list; only the filters that are present reach the query. */
final class ReturnSpecifications {

    private ReturnSpecifications() {
    }

    /** {@code pattern} is a pre-built lower-case LIKE pattern over order number, customer, phone and product name. */
    @SuppressWarnings("unchecked")
    static Specification<ReturnRequest> adminSearch(ReturnStatus status, String pattern) {
        return (root, query, cb) -> {
            boolean countQuery = query.getResultType() == Long.class || query.getResultType() == long.class;
            Join<ReturnRequest, Order> order;
            Join<ReturnRequest, OrderItem> item;
            Join<ReturnRequest, User> user;
            if (countQuery) {
                order = root.join("order", JoinType.INNER);
                item = root.join("orderItem", JoinType.INNER);
                user = root.join("user", JoinType.INNER);
            } else {
                order = (Join<ReturnRequest, Order>) (Object) root.fetch("order", JoinType.INNER);
                item = (Join<ReturnRequest, OrderItem>) (Object) root.fetch("orderItem", JoinType.INNER);
                user = (Join<ReturnRequest, User>) (Object) root.fetch("user", JoinType.INNER);
            }
            List<Predicate> ps = new ArrayList<>(2);
            if (status != null) {
                ps.add(cb.equal(root.get("status"), status));
            }
            if (pattern != null) {
                ps.add(cb.or(
                        cb.like(cb.lower(order.<String>get("orderNumber")), pattern),
                        cb.like(cb.lower(order.<String>get("customerEmail")), pattern),
                        cb.like(cb.lower(user.<String>get("name")), pattern),
                        cb.like(order.<String>get("shipPhone"), pattern),
                        cb.like(cb.lower(item.<String>get("productName")), pattern)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
