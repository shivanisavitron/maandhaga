package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;

public interface NewsletterSubscriberRepository extends JpaRepository<NewsletterSubscriber, Long>, JpaSpecificationExecutor<NewsletterSubscriber> {

    Optional<NewsletterSubscriber> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByStatus(NewsletterStatus status);

    /** Admin list; {@code pattern} is a pre-built lower-case LIKE pattern or null, {@code status} optional. */
    default Page<NewsletterSubscriber> search(String pattern, NewsletterStatus status, Pageable pageable) {
        return findAll(NewsletterSpecifications.adminSearch(pattern, status), pageable);
    }
}
