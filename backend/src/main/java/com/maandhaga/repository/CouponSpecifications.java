package com.maandhaga.repository;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Coupon;

import jakarta.persistence.criteria.Predicate;

/** Dynamic predicates for the admin coupon list (only present filters are added; no untyped null parameters). */
final class CouponSpecifications {

    private CouponSpecifications() {
    }

    /** {@code pattern}: pre-built lower-case LIKE pattern over code and description, or null; {@code active} optional. */
    static Specification<Coupon> adminSearch(String pattern, Boolean active) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>(2);
            if (active != null) {
                ps.add(cb.equal(root.<Boolean>get("active"), active));
            }
            if (pattern != null) {
                ps.add(cb.or(
                        cb.like(cb.lower(root.<String>get("code")), pattern),
                        cb.like(cb.lower(root.<String>get("description")), pattern)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
