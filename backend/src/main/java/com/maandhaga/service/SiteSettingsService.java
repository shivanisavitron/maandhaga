package com.maandhaga.service;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Typed, cached access to the editable business settings (table site_settings, PLAN section 4).
 * <p>Reads are served from an in-memory snapshot refreshed at most every 60 seconds and evicted on every write.
 * Missing, null or unparsable values fall back to the built-in defaults in {@link SiteSettingKeys#DEFAULTS};
 * the typed getters never throw because of bad stored data (they log a warning instead).
 */
public interface SiteSettingsService {

    /** Raw string value; the default when the key has no stored value; {@code null} for a completely unknown key. */
    String getString(String key);

    /** Integer value (a decimal such as "7.0" is accepted and truncated). */
    int getInt(String key);

    BigDecimal getBigDecimal(String key);

    /** "true" / "false" (case-insensitive). */
    boolean getBoolean(String key);

    /** The value parsed as JSON; a missing/invalid value yields the (parsed) default, else a null node. */
    JsonNode getJson(String key);

    /** Every setting (stored values merged over the defaults) as group -> (key -> value), sorted by name. */
    Map<String, Map<String, String>> getAllGrouped();

    /**
     * Upserts the given settings (key -> raw value; {@code null} is stored as an empty string), then evicts the
     * cache. Unknown keys are created in the group derived from the key prefix. All values are validated first
     * and nothing is written when one is invalid.
     *
     * @throws IllegalArgumentException when a key is blank or a value does not fit the setting's type
     */
    void updateAll(Map<String, String> values);

    /** Returns the reason why {@code value} is not acceptable for {@code key}, or empty when it is fine. */
    Optional<String> validate(String key, String value);

    /** Drops the cached snapshot so the next read reloads from the database. */
    void evictCache();
}
