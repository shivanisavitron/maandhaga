package com.maandhaga.dto.response.cms;

import java.math.BigDecimal;
import java.util.List;

/** The settings editor view: every setting grouped, with type metadata for rendering the right input. */
public record SettingsViewDto(List<Group> groups) {

    public record Group(String group, String label, List<Setting> settings) {
    }

    /**
     * @param type         NUMBER, INTEGER, BOOLEAN, TEXT, EMAIL, MEDIA_URL, LINK_URL, SOCIAL_URL, ENUM or JSON
     * @param value        typed current value (number, boolean, string or object)
     * @param defaultValue typed built-in default
     * @param min          lower bound for numbers (null when none)
     * @param max          upper bound for numbers (null when none)
     * @param maxLength    maximum length for text types (null when none)
     * @param options      allowed values for ENUM
     * @param publicValue  true when the value is exposed by the public GET site/config
     */
    public record Setting(String key, String label, String type, Object value, Object defaultValue,
            BigDecimal min, BigDecimal max, Integer maxLength, List<String> options, boolean publicValue) {
    }
}
