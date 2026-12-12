package com.maandhaga.security;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Small in-memory sliding-window event counter keyed by string (single instance deployment). Callers
 * {@link #record(String)} an event and ask {@link #count(String, Duration)} how many happened inside the window.
 */
public class SlidingWindowRateLimiter {

    private static final int PURGE_THRESHOLD = 10_000;

    private final ConcurrentHashMap<String, Deque<Long>> events = new ConcurrentHashMap<>();
    private final LongSupplier nowMillis;
    private final long retentionMillis;

    public SlidingWindowRateLimiter(Duration retention) {
        this(retention, System::currentTimeMillis);
    }

    public SlidingWindowRateLimiter(Duration retention, LongSupplier nowMillis) {
        this.retentionMillis = retention.toMillis();
        this.nowMillis = nowMillis;
    }

    public void record(String key) {
        long now = nowMillis.getAsLong();
        if (events.size() > PURGE_THRESHOLD) {
            purge(now);
        }
        Deque<Long> deque = events.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            deque.addLast(now);
            trim(deque, now - retentionMillis);
        }
    }

    /** Events for {@code key} newer than {@code window} (never more than the retention). */
    public int count(String key, Duration window) {
        Deque<Long> deque = events.get(key);
        if (deque == null) {
            return 0;
        }
        long now = nowMillis.getAsLong();
        long cutoff = now - Math.min(window.toMillis(), retentionMillis);
        synchronized (deque) {
            trim(deque, now - retentionMillis);
            int n = 0;
            for (Long t : deque) {
                if (t > cutoff) {
                    n++;
                }
            }
            return n;
        }
    }

    public boolean isLimited(String key, int maxEvents, Duration window) {
        return count(key, window) >= maxEvents;
    }

    public void clear(String key) {
        events.remove(key);
    }

    private static void trim(Deque<Long> deque, long cutoff) {
        while (!deque.isEmpty() && deque.peekFirst() <= cutoff) {
            deque.removeFirst();
        }
    }

    private void purge(long now) {
        long cutoff = now - retentionMillis;
        events.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                trim(e.getValue(), cutoff);
                return e.getValue().isEmpty();
            }
        });
    }
}
