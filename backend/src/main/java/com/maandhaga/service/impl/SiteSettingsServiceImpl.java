package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.NullNode;
import com.maandhaga.entity.SiteSetting;
import com.maandhaga.repository.SiteSettingRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

@Service
public class SiteSettingsServiceImpl implements SiteSettingsService {

    private static final Logger log = LoggerFactory.getLogger(SiteSettingsServiceImpl.class);

    /** Cache time-to-live in milliseconds. */
    static final long TTL_MILLIS = 60_000L;

    private record Snapshot(Map<String, String> values, Map<String, String> groups, long loadedAtMillis) {
    }

    private final SiteSettingRepository repository;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final AtomicReference<Snapshot> cache = new AtomicReference<>();
    private final Object loadLock = new Object();

    @Autowired
    public SiteSettingsServiceImpl(SiteSettingRepository repository, ObjectMapper objectMapper) {
        this(repository, objectMapper, Clock.systemUTC());
    }

    /** Test seam: lets tests move the clock to exercise the TTL. */
    public SiteSettingsServiceImpl(SiteSettingRepository repository, ObjectMapper objectMapper, Clock clock) {
        this.repository = repository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    // ---- reads ---------------------------------------------------------------------------------------------

    @Override
    public String getString(String key) {
        String stored = snapshot().values().get(key);
        return stored != null ? stored : SiteSettingKeys.DEFAULTS.get(key);
    }

    @Override
    public int getInt(String key) {
        return getBigDecimal(key).intValue();
    }

    @Override
    public BigDecimal getBigDecimal(String key) {
        String stored = snapshot().values().get(key);
        if (stored != null && !stored.isBlank()) {
            try {
                return new BigDecimal(stored.trim());
            } catch (NumberFormatException e) {
                log.warn("Setting {} has a non-numeric value '{}'; using the default", key, stored);
            }
        }
        return new BigDecimal(requireDefault(key).trim());
    }

    @Override
    public boolean getBoolean(String key) {
        String stored = snapshot().values().get(key);
        if (stored != null) {
            String v = stored.trim();
            if (v.equalsIgnoreCase("true")) {
                return true;
            }
            if (v.equalsIgnoreCase("false")) {
                return false;
            }
            log.warn("Setting {} has a non-boolean value '{}'; using the default", key, stored);
        }
        return Boolean.parseBoolean(requireDefault(key).trim());
    }

    @Override
    public JsonNode getJson(String key) {
        String stored = snapshot().values().get(key);
        if (stored != null && !stored.isBlank()) {
            try {
                return objectMapper.readTree(stored);
            } catch (Exception e) {
                log.warn("Setting {} does not contain valid JSON; using the default", key);
            }
        }
        String def = SiteSettingKeys.DEFAULTS.get(key);
        if (def != null && !def.isBlank()) {
            try {
                return objectMapper.readTree(def);
            } catch (Exception e) {
                log.warn("Default of setting {} is not valid JSON", key);
            }
        }
        return NullNode.getInstance();
    }

    @Override
    public Map<String, Map<String, String>> getAllGrouped() {
        Snapshot s = snapshot();
        Map<String, String> merged = new LinkedHashMap<>(SiteSettingKeys.DEFAULTS);
        merged.putAll(s.values());
        Map<String, Map<String, String>> grouped = new TreeMap<>();
        for (Map.Entry<String, String> e : new TreeMap<>(merged).entrySet()) {
            String group = s.groups().getOrDefault(e.getKey(), SiteSettingKeys.groupOf(e.getKey()));
            grouped.computeIfAbsent(group, g -> new TreeMap<>()).put(e.getKey(), e.getValue() == null ? "" : e.getValue());
        }
        return grouped;
    }

    // ---- writes --------------------------------------------------------------------------------------------

    @Override
    @Transactional
    public void updateAll(Map<String, String> values) {
        if (values == null || values.isEmpty()) {
            return;
        }
        for (Map.Entry<String, String> e : values.entrySet()) {
            validate(e.getKey(), e.getValue()).ifPresent(msg -> {
                throw new IllegalArgumentException(msg);
            });
        }
        Map<String, SiteSetting> existing = new HashMap<>();
        for (SiteSetting row : repository.findBySettingKeyIn(values.keySet())) {
            existing.put(row.getSettingKey(), row);
        }
        for (Map.Entry<String, String> e : values.entrySet()) {
            SiteSetting row = existing.get(e.getKey());
            if (row == null) {
                row = new SiteSetting();
                row.setSettingKey(e.getKey());
                row.setSettingGroup(SiteSettingKeys.groupOf(e.getKey()));
            }
            row.setSettingValue(e.getValue() == null ? "" : e.getValue());
            repository.save(row);
        }
        repository.flush();
        evictAfterCommit();
    }

    @Override
    public Optional<String> validate(String key, String value) {
        if (key == null || key.isBlank()) {
            return Optional.of("Setting key must not be blank");
        }
        if (key.length() > 120) {
            return Optional.of("Setting key is too long: " + key);
        }
        String v = value == null ? "" : value.trim();
        if (SiteSettingKeys.NUMERIC_KEYS.contains(key)) {
            try {
                if (new BigDecimal(v).signum() < 0) {
                    return Optional.of("Setting " + key + " must not be negative");
                }
            } catch (NumberFormatException e) {
                return Optional.of("Setting " + key + " must be a number");
            }
        } else if (SiteSettingKeys.BOOLEAN_KEYS.contains(key)) {
            if (!v.equalsIgnoreCase("true") && !v.equalsIgnoreCase("false")) {
                return Optional.of("Setting " + key + " must be true or false");
            }
        } else if (SiteSettingKeys.JSON_KEYS.contains(key)) {
            try {
                JsonNode node = objectMapper.readTree(v);
                if (node == null || !node.isObject()) {
                    return Optional.of("Setting " + key + " must be a JSON object");
                }
            } catch (Exception e) {
                return Optional.of("Setting " + key + " must be valid JSON");
            }
        } else if (SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL.equals(key)
                && !SiteSettingKeys.CANCELLABLE_STATUSES.contains(v)) {
            return Optional.of("Setting " + key + " must be one of " + SiteSettingKeys.CANCELLABLE_STATUSES);
        }
        return Optional.empty();
    }

    @Override
    public void evictCache() {
        cache.set(null);
    }

    // ---- internals -----------------------------------------------------------------------------------------

    private void evictAfterCommit() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            // Evict only once the new values are visible, otherwise a concurrent read could re-cache old data.
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    evictCache();
                }
            });
        }
        evictCache();
    }

    private Snapshot snapshot() {
        Snapshot s = cache.get();
        long now = clock.millis();
        if (s != null && now - s.loadedAtMillis() < TTL_MILLIS) {
            return s;
        }
        synchronized (loadLock) {
            s = cache.get();
            if (s != null && now - s.loadedAtMillis() < TTL_MILLIS) {
                return s;
            }
            Snapshot fresh = load(now);
            cache.set(fresh);
            return fresh;
        }
    }

    private Snapshot load(long nowMillis) {
        Map<String, String> values = new HashMap<>();
        Map<String, String> groups = new HashMap<>();
        Collection<SiteSetting> rows = repository.findAll();
        for (SiteSetting row : rows) {
            if (row.getSettingValue() != null) {
                values.put(row.getSettingKey(), row.getSettingValue());
            }
            groups.put(row.getSettingKey(), row.getSettingGroup());
        }
        return new Snapshot(Map.copyOf(values), Map.copyOf(groups), nowMillis);
    }

    private static String requireDefault(String key) {
        String def = SiteSettingKeys.DEFAULTS.get(key);
        if (def == null) {
            throw new IllegalStateException("Unknown setting key: " + key);
        }
        return def;
    }
}
