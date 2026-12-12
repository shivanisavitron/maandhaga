package com.maandhaga.service.cms;

import java.time.Clock;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.maandhaga.dto.response.cms.SiteConfigDto;
import com.maandhaga.dto.response.cms.SiteConfigDto.Announcement;
import com.maandhaga.dto.response.cms.SiteConfigDto.Brand;
import com.maandhaga.dto.response.cms.SiteConfigDto.Business;
import com.maandhaga.dto.response.cms.SiteConfigDto.Cod;
import com.maandhaga.dto.response.cms.SiteConfigDto.Contact;
import com.maandhaga.dto.response.cms.SiteConfigDto.MenuLink;
import com.maandhaga.dto.response.cms.SiteConfigDto.Newsletter;
import com.maandhaga.dto.response.cms.SiteConfigDto.Payments;
import com.maandhaga.dto.response.cms.SiteConfigDto.Returns;
import com.maandhaga.dto.response.cms.SiteConfigDto.Seo;
import com.maandhaga.dto.response.cms.SiteConfigDto.Shipping;
import com.maandhaga.dto.response.cms.SiteConfigDto.Social;
import com.maandhaga.dto.response.cms.SiteConfigDto.Tax;
import com.maandhaga.dto.response.cms.SiteConfigDto.Theme;
import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.enums.MenuGroup;
import com.maandhaga.repository.MenuItemRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

/**
 * Builds the public site configuration from an explicit whitelist of settings plus the active menu items and
 * caches it for 60 seconds. Every CMS/settings write calls {@link #evict()}; the eviction also runs after the
 * surrounding transaction completes (commit or rollback) so no stale or uncommitted snapshot survives.
 */
@Service
public class SiteConfigService {

    /** Cache time-to-live in milliseconds. */
    public static final long TTL_MILLIS = 60_000L;

    private record Snapshot(SiteConfigDto config, long loadedAtMillis) {
    }

    private final SiteSettingsService settings;
    private final MenuItemRepository menuRepository;
    private final Clock clock;
    private final AtomicReference<Snapshot> cache = new AtomicReference<>();

    @Autowired
    public SiteConfigService(SiteSettingsService settings, MenuItemRepository menuRepository) {
        this(settings, menuRepository, Clock.systemUTC());
    }

    /** Test seam: lets tests move the clock to exercise the TTL. */
    public SiteConfigService(SiteSettingsService settings, MenuItemRepository menuRepository, Clock clock) {
        this.settings = settings;
        this.menuRepository = menuRepository;
        this.clock = clock;
    }

    public SiteConfigDto get() {
        long now = clock.millis();
        Snapshot s = cache.get();
        if (s != null && now - s.loadedAtMillis() < TTL_MILLIS) {
            return s.config();
        }
        Snapshot fresh = new Snapshot(build(), now);
        cache.set(fresh);
        return fresh.config();
    }

    /** Drops the cached configuration now and again once the current transaction (if any) has completed. */
    public void evict() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    cache.set(null);
                }
            });
        }
        cache.set(null);
    }

    private SiteConfigDto build() {
        Brand brand = new Brand(str(SiteSettingKeys.BRAND_NAME), str(SiteSettingKeys.BRAND_TAGLINE),
                str(SiteSettingKeys.BRAND_LOGO_URL), str(SiteSettingKeys.BRAND_FAVICON_URL));
        Theme theme = new Theme(ThemePalette.fromJson(settings.getJson(SiteSettingKeys.THEME_COLORS), null));
        Announcement announcement = new Announcement(settings.getBoolean(SiteSettingKeys.ANNOUNCEMENT_ENABLED),
                str(SiteSettingKeys.ANNOUNCEMENT_TEXT), str(SiteSettingKeys.ANNOUNCEMENT_LINK));
        Contact contact = new Contact(str(SiteSettingKeys.CONTACT_EMAIL), str(SiteSettingKeys.CONTACT_PHONE),
                str(SiteSettingKeys.CONTACT_ADDRESS));
        Social social = new Social(str(SiteSettingKeys.SOCIAL_INSTAGRAM), str(SiteSettingKeys.SOCIAL_FACEBOOK),
                str(SiteSettingKeys.SOCIAL_PINTEREST), str(SiteSettingKeys.SOCIAL_YOUTUBE),
                str(SiteSettingKeys.SOCIAL_WHATSAPP));
        Seo seo = new Seo(str(SiteSettingKeys.SEO_DEFAULT_TITLE), str(SiteSettingKeys.SEO_DEFAULT_DESCRIPTION));
        Newsletter newsletter = new Newsletter(str(SiteSettingKeys.NEWSLETTER_TITLE),
                str(SiteSettingKeys.NEWSLETTER_SUBTITLE));
        Business business = new Business(
                new Cod(settings.getBoolean(SiteSettingKeys.COD_ENABLED),
                        MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.COD_FEE)),
                        MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.COD_MAX_ORDER_AMOUNT))),
                new Shipping(MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD)),
                        MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE))),
                new Payments(settings.getBoolean(SiteSettingKeys.PAYMENTS_ONLINE_ENABLED)),
                new Tax(settings.getBoolean(SiteSettingKeys.TAX_PRICES_INCLUSIVE),
                        MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.TAX_GST_RATE_PERCENT))),
                new Returns(settings.getInt(SiteSettingKeys.RETURNS_WINDOW_DAYS)));
        return new SiteConfigDto(brand, theme, announcement, menus(), contact, social, seo, newsletter, business);
    }

    private Map<String, List<MenuLink>> menus() {
        Map<MenuGroup, List<MenuLink>> grouped = new EnumMap<>(MenuGroup.class);
        for (MenuGroup g : MenuGroup.values()) {
            grouped.put(g, new ArrayList<>());
        }
        for (MenuItem item : menuRepository.findByActiveTrueOrderByMenuAscSortOrderAscIdAsc()) {
            grouped.get(item.getMenu()).add(new MenuLink(item.getLabel(), item.getUrl(), item.isOpenInNewTab()));
        }
        Map<String, List<MenuLink>> out = new LinkedHashMap<>();
        grouped.forEach((g, links) -> out.put(g.name(), List.copyOf(links)));
        return out;
    }

    private String str(String key) {
        String v = settings.getString(key);
        return v == null ? "" : v;
    }
}
