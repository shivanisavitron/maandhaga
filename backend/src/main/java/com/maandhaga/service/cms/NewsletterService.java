package com.maandhaga.service.cms;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import com.maandhaga.dto.response.cms.NewsletterSubscribeResponse;
import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.repository.NewsletterSubscriberRepository;
import com.maandhaga.security.SlidingWindowRateLimiter;
import com.maandhaga.security.TooManyRequestsException;
import com.maandhaga.service.MailService;

/**
 * Public newsletter sign-up. Idempotent (a repeated address is a quiet success), re-subscribes addresses that had
 * unsubscribed, sends the welcome mail only when the address becomes subscribed, and is rate limited per client IP.
 * Deliberately not transactional as a whole: each repository call commits on its own, so a concurrent duplicate
 * insert can be caught and treated as success without poisoning a surrounding transaction.
 */
@Service
public class NewsletterService {

    private static final Logger log = LoggerFactory.getLogger(NewsletterService.class);

    static final int MAX_PER_IP = 10;
    static final Duration WINDOW = Duration.ofMinutes(10);
    static final String MESSAGE = "Thank you for subscribing.";

    private final NewsletterSubscriberRepository repository;
    private final MailService mailService;
    private final SlidingWindowRateLimiter limiter = new SlidingWindowRateLimiter(WINDOW);

    public NewsletterService(NewsletterSubscriberRepository repository, MailService mailService) {
        this.repository = repository;
        this.mailService = mailService;
    }

    /** Result is identical for new, repeated and re-subscribed addresses. */
    public NewsletterSubscribeResponse subscribe(String rawEmail, String clientIp) {
        String ip = clientIp == null || clientIp.isBlank() ? "unknown" : clientIp;
        if (limiter.isLimited(ip, MAX_PER_IP, WINDOW)) {
            throw new TooManyRequestsException("Too many sign-up attempts. Please try again in a few minutes.");
        }
        limiter.record(ip);

        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        NewsletterSubscriber existing = repository.findByEmailIgnoreCase(email).orElse(null);
        if (existing == null) {
            NewsletterSubscriber s = new NewsletterSubscriber();
            s.setEmail(email);
            s.setStatus(NewsletterStatus.SUBSCRIBED);
            s.setSubscribedAt(Instant.now());
            try {
                repository.saveAndFlush(s);
                mailService.sendNewsletterWelcome(email);
            } catch (DataIntegrityViolationException e) {
                log.debug("Concurrent newsletter sign-up for the same address treated as success");
            }
        } else if (existing.getStatus() == NewsletterStatus.UNSUBSCRIBED) {
            existing.setStatus(NewsletterStatus.SUBSCRIBED);
            existing.setSubscribedAt(Instant.now());
            existing.setUnsubscribedAt(null);
            repository.save(existing);
            mailService.sendNewsletterWelcome(email);
        }
        return new NewsletterSubscribeResponse(true, MESSAGE);
    }
}
