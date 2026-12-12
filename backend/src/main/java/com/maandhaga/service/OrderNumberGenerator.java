package com.maandhaga.service;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Random;
import java.util.function.Predicate;

import org.springframework.stereotype.Component;

import com.maandhaga.repository.OrderRepository;

/**
 * Order numbers like {@code MD-20261118-48213}: the Indian business date (Asia/Kolkata, the JVM runs in UTC) and five
 * random digits. Uniqueness is checked against the database; the unique index is the final guard.
 */
@Component
public class OrderNumberGenerator {

    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DATE = DateTimeFormatter.BASIC_ISO_DATE;
    private static final int MAX_ATTEMPTS = 25;

    private final OrderRepository orderRepository;
    private final Random random = new SecureRandom();

    public OrderNumberGenerator(OrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    /** A number that does not exist yet (check-then-insert; never rely on catching a unique violation). */
    public String next() {
        return generate(orderRepository::existsByOrderNumber, Clock.system(INDIA), random);
    }

    /** The pure part (public for tests): date from {@code clock} in India, random digits from {@code random}. */
    public static String generate(Predicate<String> exists, Clock clock, Random random) {
        String date = DATE.format(LocalDate.now(clock.withZone(INDIA)));
        for (int i = 0; i < MAX_ATTEMPTS; i++) {
            String candidate = "MD-" + date + "-" + (10000 + random.nextInt(90000));
            if (!exists.test(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not generate a unique order number");
    }
}
