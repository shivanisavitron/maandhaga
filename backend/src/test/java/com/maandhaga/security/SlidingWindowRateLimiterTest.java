package com.maandhaga.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;

class SlidingWindowRateLimiterTest {

    @Test
    void countsOnlyEventsInsideTheWindow() {
        AtomicLong now = new AtomicLong(1_000_000);
        SlidingWindowRateLimiter limiter = new SlidingWindowRateLimiter(Duration.ofHours(1), now::get);
        Duration window = Duration.ofMinutes(15);

        for (int i = 0; i < 3; i++) {
            limiter.record("k");
            now.addAndGet(60_000);
        }
        assertThat(limiter.count("k", window)).isEqualTo(3);
        assertThat(limiter.isLimited("k", 3, window)).isTrue();
        assertThat(limiter.isLimited("k", 4, window)).isFalse();
        assertThat(limiter.count("other", window)).isZero();

        now.addAndGet(Duration.ofMinutes(14).toMillis());
        assertThat(limiter.count("k", window)).isLessThan(3);
        now.addAndGet(Duration.ofMinutes(20).toMillis());
        assertThat(limiter.count("k", window)).isZero();
        assertThat(limiter.isLimited("k", 1, window)).isFalse();
    }

    @Test
    void clearForgetsTheKey() {
        SlidingWindowRateLimiter limiter = new SlidingWindowRateLimiter(Duration.ofHours(1));
        limiter.record("k");
        limiter.record("k");
        limiter.clear("k");
        assertThat(limiter.count("k", Duration.ofMinutes(5))).isZero();
    }
}
