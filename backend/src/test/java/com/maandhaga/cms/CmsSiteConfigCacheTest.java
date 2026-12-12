package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.dto.response.cms.SiteConfigDto;
import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.enums.MenuGroup;
import com.maandhaga.repository.MenuItemRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.cms.SiteConfigService;

/** Pure unit test of the 60 s cache of the public configuration (mutable clock, no Spring, no database). */
class CmsSiteConfigCacheTest {

    /** A clock whose time the test advances by hand. */
    private static final class MutableClock extends Clock {
        private long millis = 1_000_000L;

        void advance(long ms) {
            millis += ms;
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return Instant.ofEpochMilli(millis);
        }

        @Override
        public long millis() {
            return millis;
        }
    }

    private SiteSettingsService settings;
    private MenuItemRepository menus;
    private MutableClock clock;
    private SiteConfigService service;

    @BeforeEach
    void setUp() throws Exception {
        settings = mock(SiteSettingsService.class);
        menus = mock(MenuItemRepository.class);
        clock = new MutableClock();
        service = new SiteConfigService(settings, menus, clock);
        ObjectMapper om = new ObjectMapper();
        SiteSettingKeys.DEFAULTS.forEach((k, v) -> when(settings.getString(k)).thenReturn(v));
        when(settings.getBoolean(org.mockito.ArgumentMatchers.anyString())).thenReturn(true);
        when(settings.getBigDecimal(org.mockito.ArgumentMatchers.anyString())).thenReturn(new BigDecimal("49"));
        when(settings.getInt(org.mockito.ArgumentMatchers.anyString())).thenReturn(7);
        when(settings.getJson(SiteSettingKeys.THEME_COLORS))
                .thenReturn(om.readTree(SiteSettingKeys.DEFAULTS.get(SiteSettingKeys.THEME_COLORS)));
        MenuItem item = new MenuItem();
        item.setMenu(MenuGroup.HEADER);
        item.setLabel("Shop");
        item.setUrl("/shop");
        when(menus.findByActiveTrueOrderByMenuAscSortOrderAscIdAsc()).thenReturn(List.of(item));
    }

    @Test
    void servesFromCacheWithinTheTtlAndReloadsAfterIt() {
        SiteConfigDto first = service.get();
        SiteConfigDto second = service.get();
        assertThat(second).isSameAs(first);
        verify(menus, times(1)).findByActiveTrueOrderByMenuAscSortOrderAscIdAsc();

        clock.advance(SiteConfigService.TTL_MILLIS - 1);
        assertThat(service.get()).isSameAs(first);
        verify(menus, times(1)).findByActiveTrueOrderByMenuAscSortOrderAscIdAsc();

        clock.advance(1);
        SiteConfigDto reloaded = service.get();
        assertThat(reloaded).isNotSameAs(first);
        verify(menus, times(2)).findByActiveTrueOrderByMenuAscSortOrderAscIdAsc();
    }

    @Test
    void evictForcesAReloadImmediately() {
        SiteConfigDto first = service.get();
        service.evict();
        SiteConfigDto second = service.get();
        assertThat(second).isNotSameAs(first);
        verify(menus, times(2)).findByActiveTrueOrderByMenuAscSortOrderAscIdAsc();
    }

    @Test
    void buildsMenusGroupedByTypeWithEveryTypePresentAndMoneyAtScaleTwo() {
        SiteConfigDto c = service.get();
        assertThat(c.menus().keySet()).containsExactly("HEADER", "FOOTER_SHOP", "FOOTER_HELP", "FOOTER_COMPANY",
                "SOCIAL");
        assertThat(c.menus().get("HEADER")).hasSize(1);
        assertThat(c.menus().get("SOCIAL")).isEmpty();
        assertThat(c.business().cod().fee()).isEqualByComparingTo("49").extracting(BigDecimal::scale).isEqualTo(2);
    }
}
