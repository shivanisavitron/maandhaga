package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.repository.SiteSettingRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.impl.SiteSettingsServiceImpl;

/**
 * Settings service behaviour. Tests are transactional (rolled back), so a service instance built by the test sees
 * its own uncommitted writes and the shared database is never changed.
 */
class SiteSettingsServiceTest extends AbstractSchemaTest {

    @Autowired
    SiteSettingRepository repository;
    @Autowired
    ObjectMapper objectMapper;
    @Autowired
    SiteSettingsService springBean;

    /** Mutable clock for TTL tests. */
    static final class TestClock extends Clock {
        private Instant now = Instant.parse("2026-01-01T00:00:00Z");

        void advanceSeconds(long s) {
            now = now.plusSeconds(s);
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private SiteSettingsServiceImpl service(TestClock clock) {
        return new SiteSettingsServiceImpl(repository, objectMapper, clock);
    }

    private void setRaw(String key, String value) {
        int updated = jdbc.update("update site_settings set setting_value = ? where setting_key = ?", value, key);
        assertThat(updated).isEqualTo(1);
        em.clear(); // JDBC bypassed Hibernate: drop stale managed entities so the service re-reads the rows
    }

    @Test
    void springBeanIsWiredAndServesSeededDefaults() {
        assertThat(springBean).isNotNull();
        assertThat(springBean.getString(SiteSettingKeys.BRAND_NAME)).isEqualTo("MAANDHAGA");
    }

    @Test
    void defaultsAreReturnedWhenKeysAreMissingFromTheDatabase() {
        jdbc.update("delete from site_settings");
        em.clear();
        SiteSettingsServiceImpl s = service(new TestClock());

        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD)).isEqualByComparingTo("1999");
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualByComparingTo("99");
        assertThat(s.getBoolean(SiteSettingKeys.COD_ENABLED)).isTrue();
        assertThat(s.getBigDecimal(SiteSettingKeys.COD_FEE)).isEqualByComparingTo("49");
        assertThat(s.getBigDecimal(SiteSettingKeys.COD_MAX_ORDER_AMOUNT)).isEqualByComparingTo("10000");
        assertThat(s.getBoolean(SiteSettingKeys.PAYMENTS_ONLINE_ENABLED)).isFalse();
        assertThat(s.getInt(SiteSettingKeys.RETURNS_WINDOW_DAYS)).isEqualTo(7);
        assertThat(s.getString(SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL)).isEqualTo("PROCESSING");
        assertThat(s.getBoolean(SiteSettingKeys.TAX_PRICES_INCLUSIVE)).isTrue();
        assertThat(s.getBigDecimal(SiteSettingKeys.TAX_GST_RATE_PERCENT)).isEqualByComparingTo("5");
        assertThat(s.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM)).isEqualTo(10);
        assertThat(s.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD)).isEqualTo(5);
        assertThat(s.getString(SiteSettingKeys.BRAND_NAME)).isEqualTo("MAANDHAGA");
        assertThat(s.getString(SiteSettingKeys.BRAND_TAGLINE)).isEqualTo("Elegance Woven in Tradition.");
        assertThat(s.getString(SiteSettingKeys.ANNOUNCEMENT_TEXT)).isEqualTo("Free shipping on orders above ₹1,999");
        assertThat(s.getString(SiteSettingKeys.ANNOUNCEMENT_LINK)).isEqualTo("/shop");
        assertThat(s.getBoolean(SiteSettingKeys.ANNOUNCEMENT_ENABLED)).isTrue();
        assertThat(s.getString(SiteSettingKeys.SOCIAL_INSTAGRAM)).isEmpty();
        JsonNode colors = s.getJson(SiteSettingKeys.THEME_COLORS);
        assertThat(colors.get("beige").asText()).isEqualTo("#F5F0E8");
        assertThat(colors.get("charcoal").asText()).isEqualTo("#252525");
    }

    @Test
    void unknownKeyYieldsNullStringAndFailsTypedGetters() {
        SiteSettingsServiceImpl s = service(new TestClock());
        assertThat(s.getString("does.not.exist")).isNull();
        assertThatThrownBy(() -> s.getInt("does.not.exist")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> s.getBoolean("does.not.exist")).isInstanceOf(IllegalStateException.class);
        assertThat(s.getJson("does.not.exist").isNull()).isTrue();
    }

    @Test
    void typedGettersParseStoredValues() {
        setRaw(SiteSettingKeys.SHIPPING_FLAT_RATE, "149.50");
        setRaw(SiteSettingKeys.RETURNS_WINDOW_DAYS, "14");
        setRaw(SiteSettingKeys.COD_ENABLED, "FALSE");
        setRaw(SiteSettingKeys.THEME_COLORS, "{\"beige\":\"#FFF8F0\"}");
        SiteSettingsServiceImpl s = service(new TestClock());

        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualByComparingTo(new BigDecimal("149.50"));
        assertThat(s.getInt(SiteSettingKeys.RETURNS_WINDOW_DAYS)).isEqualTo(14);
        assertThat(s.getBoolean(SiteSettingKeys.COD_ENABLED)).isFalse();
        assertThat(s.getString(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualTo("149.50");
        assertThat(s.getJson(SiteSettingKeys.THEME_COLORS).get("beige").asText()).isEqualTo("#FFF8F0");
    }

    @Test
    void unusableStoredValuesFallBackToDefaultsInsteadOfThrowing() {
        setRaw(SiteSettingKeys.SHIPPING_FLAT_RATE, "not-a-number");
        setRaw(SiteSettingKeys.COD_ENABLED, "maybe");
        setRaw(SiteSettingKeys.THEME_COLORS, "{broken");
        SiteSettingsServiceImpl s = service(new TestClock());

        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualByComparingTo("99");
        assertThat(s.getBoolean(SiteSettingKeys.COD_ENABLED)).isTrue();
        assertThat(s.getJson(SiteSettingKeys.THEME_COLORS).get("nude").asText()).isEqualTo("#D8C3B0");
    }

    @Test
    void readsAreCachedUntilEvictedOrTtlExpires() {
        TestClock clock = new TestClock();
        SiteSettingsServiceImpl s = service(clock);
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualByComparingTo("99");

        setRaw(SiteSettingKeys.SHIPPING_FLAT_RATE, "120");
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).as("still served from cache").isEqualByComparingTo("99");

        clock.advanceSeconds(59);
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).as("inside the 60 s TTL").isEqualByComparingTo("99");

        clock.advanceSeconds(2);
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).as("after the TTL").isEqualByComparingTo("120");

        setRaw(SiteSettingKeys.SHIPPING_FLAT_RATE, "130");
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).isEqualByComparingTo("120");
        s.evictCache();
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).as("after explicit eviction").isEqualByComparingTo("130");
    }

    @Test
    void updateAllWritesValuesAndEvictsTheCache() {
        SiteSettingsServiceImpl s = service(new TestClock());
        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD)).isEqualByComparingTo("1999");
        assertThat(s.getBoolean(SiteSettingKeys.COD_ENABLED)).isTrue();

        Map<String, String> changes = new HashMap<>();
        changes.put(SiteSettingKeys.SHIPPING_FREE_THRESHOLD, "2499");
        changes.put(SiteSettingKeys.COD_ENABLED, "false");
        changes.put("custom.newKey", "hello");
        changes.put(SiteSettingKeys.SOCIAL_INSTAGRAM, null);
        s.updateAll(changes);

        assertThat(s.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD)).isEqualByComparingTo("2499");
        assertThat(s.getBoolean(SiteSettingKeys.COD_ENABLED)).isFalse();
        assertThat(s.getString("custom.newKey")).isEqualTo("hello");
        assertThat(s.getString(SiteSettingKeys.SOCIAL_INSTAGRAM)).isEmpty();
        assertThat(jdbc.queryForObject("select setting_group from site_settings where setting_key = 'custom.newKey'", String.class))
                .isEqualTo("custom");
        assertThat(jdbc.queryForObject("select count(*) from site_settings where setting_key = 'shipping.freeThreshold'", Integer.class))
                .as("existing rows are updated, not duplicated").isEqualTo(1);
    }

    @Test
    void updateAllRejectsInvalidValuesAndWritesNothing() {
        SiteSettingsServiceImpl s = service(new TestClock());
        Map<String, String> changes = new HashMap<>();
        changes.put(SiteSettingKeys.COD_FEE, "75");
        changes.put(SiteSettingKeys.SHIPPING_FLAT_RATE, "abc");

        assertThatThrownBy(() -> s.updateAll(changes)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("shipping.flatRate");
        assertThat(s.getBigDecimal(SiteSettingKeys.COD_FEE)).isEqualByComparingTo("49");
        assertThat(s.validate(SiteSettingKeys.COD_ENABLED, "yes")).isPresent();
        assertThat(s.validate(SiteSettingKeys.COD_ENABLED, "true")).isEmpty();
        assertThat(s.validate(SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL, "SHIPPED")).isPresent();
        assertThat(s.validate(SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL, "CONFIRMED")).isEmpty();
        assertThat(s.validate(SiteSettingKeys.THEME_COLORS, "[1,2]")).isPresent();
        assertThat(s.validate(SiteSettingKeys.SHIPPING_FLAT_RATE, "-1")).isPresent();
        assertThat(s.validate(" ", "x")).isPresent();
    }

    @Test
    void getAllGroupedMergesStoredValuesOverDefaultsAndGroupsByPrefix() {
        jdbc.update("delete from site_settings where setting_key = 'cod.fee'");
        em.clear();
        SiteSettingsServiceImpl s = service(new TestClock());
        s.updateAll(Map.of("zzz.extra", "1"));

        Map<String, Map<String, String>> grouped = s.getAllGrouped();
        assertThat(grouped.keySet()).contains("shipping", "cod", "payments", "returns", "cancellation", "tax", "checkout",
                "inventory", "brand", "theme", "announcement", "contact", "social", "seo", "newsletter", "zzz");
        assertThat(grouped.get("cod")).containsEntry("cod.fee", "49").containsKeys("cod.enabled", "cod.maxOrderAmount");
        assertThat(grouped.get("shipping")).containsEntry("shipping.freeThreshold", "1999");
        assertThat(grouped.get("zzz")).containsEntry("zzz.extra", "1");
        List<String> groupNames = List.copyOf(grouped.keySet());
        assertThat(groupNames).isSorted();
    }

    @Test
    void concurrentReadersAlwaysSeeAConsistentValue() throws Exception {
        TestClock clock = new TestClock();
        SiteSettingsServiceImpl s = service(clock);
        int expected = s.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM);
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Future<Integer>> futures = new java.util.ArrayList<>();
            for (int t = 0; t < 8; t++) {
                futures.add(pool.submit(() -> {
                    int sum = 0;
                    for (int i = 0; i < 500; i++) {
                        sum += s.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM);
                        if (i % 100 == 0) {
                            s.evictCache();
                        }
                    }
                    return sum;
                }));
            }
            for (Future<Integer> f : futures) {
                assertThat(f.get(30, TimeUnit.SECONDS)).isEqualTo(expected * 500);
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
