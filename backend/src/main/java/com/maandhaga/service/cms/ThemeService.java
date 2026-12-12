package com.maandhaga.service.cms;

import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.ThemeRequest;
import com.maandhaga.dto.response.cms.SiteConfigDto.ThemeColors;
import com.maandhaga.dto.response.cms.ThemeDto;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

/** Reads and writes the five palette tokens (stored as the {@code theme.colors} setting). */
@Service
public class ThemeService {

    private final SiteSettingsService settings;
    private final SiteConfigService siteConfig;

    public ThemeService(SiteSettingsService settings, SiteConfigService siteConfig) {
        this.settings = settings;
        this.siteConfig = siteConfig;
    }

    @Transactional(readOnly = true)
    public ThemeDto get() {
        return toDto(ThemePalette.fromJson(settings.getJson(SiteSettingKeys.THEME_COLORS), null));
    }

    @Transactional
    public ThemeDto update(ThemeRequest request) {
        ThemeColors colors = new ThemeColors(request.white(), request.beige(), request.nude(), request.charcoal(),
                request.muted());
        settings.updateAll(Map.of(SiteSettingKeys.THEME_COLORS, ThemePalette.toJson(colors)));
        siteConfig.evict();
        return toDto(ThemePalette.fromJson(settings.getJson(SiteSettingKeys.THEME_COLORS), null));
    }

    private static ThemeDto toDto(ThemeColors colors) {
        return new ThemeDto(colors, ThemePalette.contrast(colors));
    }
}
