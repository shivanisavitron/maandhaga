package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Random;
import java.util.Set;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import com.maandhaga.repository.OrderRepository;
import com.maandhaga.service.OrderNumberGenerator;

class OrderNumberGeneratorTest {

    private static final Pattern FORMAT = Pattern.compile("^MD-\\d{8}-\\d{5}$");

    @Test
    void nextHasTheDocumentedFormat() {
        OrderRepository repo = mock(OrderRepository.class);
        when(repo.existsByOrderNumber(anyString())).thenReturn(false);
        assertThat(new OrderNumberGenerator(repo).next()).matches(FORMAT);
    }

    @Test
    void usesTheIndianBusinessDateNotTheUtcDate() {
        // 2026-11-18T20:00Z is already 2026-11-19 01:30 in India
        Clock utc = Clock.fixed(Instant.parse("2026-11-18T20:00:00Z"), ZoneOffset.UTC);
        assertThat(OrderNumberGenerator.generate(s -> false, utc, new Random(1))).startsWith("MD-20261119-");
    }

    @Test
    void retriesOnCollisionAndNeverReturnsAnExistingNumber() {
        Clock clock = Clock.fixed(Instant.parse("2026-11-18T06:00:00Z"), ZoneOffset.UTC);
        // the first three candidates of this seeded generator are "taken"; the fourth must be returned
        Random probe = new Random(42);
        Set<String> taken = new HashSet<>();
        for (int i = 0; i < 3; i++) {
            taken.add("MD-20261118-" + (10000 + probe.nextInt(90000)));
        }
        String fourth = "MD-20261118-" + (10000 + probe.nextInt(90000));
        String result = OrderNumberGenerator.generate(taken::contains, clock, new Random(42));
        assertThat(result).isEqualTo(fourth).matches(FORMAT);
        assertThat(taken).doesNotContain(result);
    }

    @Test
    void givesUpWhenEveryCandidateIsTaken() {
        assertThatThrownBy(() -> OrderNumberGenerator.generate(s -> true, Clock.systemUTC(), new Random(7)))
                .isInstanceOf(IllegalStateException.class);
    }
}
