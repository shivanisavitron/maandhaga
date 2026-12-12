package com.maandhaga.repository;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;

import jakarta.persistence.criteria.Predicate;

/** Dynamic predicates for the admin newsletter list (only present filters are added). */
final class NewsletterSpecifications {

    private NewsletterSpecifications() {
    }

    static Specification<NewsletterSubscriber> adminSearch(String pattern, NewsletterStatus status) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>(2);
            if (status != null) {
                ps.add(cb.equal(root.get("status"), status));
            }
            if (pattern != null) {
                ps.add(cb.like(cb.lower(root.<String>get("email")), pattern));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
