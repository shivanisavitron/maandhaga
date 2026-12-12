package com.maandhaga.service.cms;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.dto.response.ApiResponse.FieldError;
import com.maandhaga.dto.response.cms.SettingsViewDto;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.cms.SettingDefinitions.Checked;
import com.maandhaga.service.cms.SettingDefinitions.Def;

/** The SUPER_ADMIN settings editor: grouped read and all-or-nothing batch update with per-key validation. */
@Service
public class SettingsAdminService {

    private final SiteSettingsService settings;
    private final SiteConfigService siteConfig;
    private final ObjectMapper objectMapper;

    public SettingsAdminService(SiteSettingsService settings, SiteConfigService siteConfig,
            ObjectMapper objectMapper) {
        this.settings = settings;
        this.siteConfig = siteConfig;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public SettingsViewDto view() {
        Map<String, List<SettingsViewDto.Setting>> byGroup = new LinkedHashMap<>();
        SettingDefinitions.groupLabels().keySet().forEach(g -> byGroup.put(g, new ArrayList<>()));
        for (Def def : SettingDefinitions.all().values()) {
            String group = SiteSettingKeys.groupOf(def.key());
            byGroup.computeIfAbsent(group, g -> new ArrayList<>()).add(new SettingsViewDto.Setting(
                    def.key(), def.label(), def.type().name(), typed(def, settings.getString(def.key())),
                    typed(def, SiteSettingKeys.DEFAULTS.get(def.key())), def.min(), def.max(), def.maxLength(),
                    def.options(), def.publicValue()));
        }
        List<SettingsViewDto.Group> groups = new ArrayList<>();
        byGroup.forEach((g, list) -> {
            if (!list.isEmpty()) {
                groups.add(new SettingsViewDto.Group(g, SettingDefinitions.groupLabels().getOrDefault(g, g), list));
            }
        });
        return new SettingsViewDto(groups);
    }

    /**
     * Validates every entry first; nothing is written unless all are valid. Unknown keys are rejected.
     *
     * @throws CmsValidationException with one field error per invalid key
     */
    @Transactional
    public SettingsViewDto update(Map<String, JsonNode> values) {
        List<FieldError> errors = new ArrayList<>();
        Map<String, String> canonical = new LinkedHashMap<>();
        for (Map.Entry<String, JsonNode> e : values.entrySet()) {
            Def def = SettingDefinitions.get(e.getKey());
            if (def == null) {
                errors.add(new FieldError(String.valueOf(e.getKey()), "Unknown setting"));
                continue;
            }
            Checked checked = SettingDefinitions.check(def, e.getValue());
            if (checked.error() != null) {
                errors.add(new FieldError(def.key(), checked.error()));
            } else {
                canonical.put(def.key(), checked.value());
            }
        }
        if (!errors.isEmpty()) {
            throw new CmsValidationException(errors);
        }
        settings.updateAll(canonical);
        siteConfig.evict();
        return view();
    }

    /** Converts a stored string to the JSON-friendly value of the setting's type (falls back to null if unusable). */
    private Object typed(Def def, String raw) {
        if (raw == null) {
            return null;
        }
        try {
            return switch (def.type()) {
                case NUMBER -> new BigDecimal(raw.trim());
                case INTEGER -> new BigDecimal(raw.trim()).intValue();
                case BOOLEAN -> Boolean.parseBoolean(raw.trim());
                case JSON -> objectMapper.readTree(raw);
                default -> raw;
            };
        } catch (Exception e) {
            return raw;
        }
    }
}
