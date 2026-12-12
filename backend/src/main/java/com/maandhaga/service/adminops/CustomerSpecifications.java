package com.maandhaga.service.adminops;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

/**
 * Predicates for the admin customer screens. A "customer" is a user that has the CUSTOMER role and neither ADMIN nor
 * SUPER_ADMIN. Only filters that are present are added (no untyped null parameters reach PostgreSQL).
 */
final class CustomerSpecifications {

    private CustomerSpecifications() {
    }

    /** Escapes LIKE wildcards (escape character is a backslash) and wraps the term in %...%. */
    static String containsPattern(String term, boolean lowerCase) {
        if (term == null || term.isBlank()) {
            return null;
        }
        String t = term.trim();
        if (lowerCase) {
            t = t.toLowerCase(Locale.ROOT);
        }
        return "%" + t.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    /** @param lowerPattern pattern for lower(name)/lower(email); @param phonePattern pattern for the raw phone */
    static Specification<User> customers(String lowerPattern, String phonePattern, UserStatus status) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>(4);
            ps.add(hasAnyRole(root, query, cb, List.of(RoleName.CUSTOMER)));
            ps.add(cb.not(hasAnyRole(root, query, cb, List.of(RoleName.ADMIN, RoleName.SUPER_ADMIN))));
            if (status != null) {
                ps.add(cb.equal(root.get("status"), status));
            }
            if (lowerPattern != null) {
                ps.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), lowerPattern, '\\'),
                        cb.like(cb.lower(root.<String>get("email")), lowerPattern, '\\'),
                        cb.like(root.<String>get("phone"), phonePattern == null ? lowerPattern : phonePattern, '\\')));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }

    /** Users created in [from, to). */
    static Specification<User> createdBetween(Instant from, Instant to) {
        return (root, query, cb) -> cb.and(
                cb.greaterThanOrEqualTo(root.<Instant>get("createdAt"), from),
                cb.lessThan(root.<Instant>get("createdAt"), to));
    }

    private static Predicate hasAnyRole(Root<User> root, CriteriaQuery<?> query, CriteriaBuilder cb,
            List<RoleName> names) {
        Subquery<Long> sq = query.subquery(Long.class);
        Root<User> u = sq.from(User.class);
        Join<User, Role> r = u.join("roles");
        sq.select(u.<Long>get("id")).where(cb.equal(u.get("id"), root.get("id")), r.get("name").in(names));
        return cb.exists(sq);
    }
}
