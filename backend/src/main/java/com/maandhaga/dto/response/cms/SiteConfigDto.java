package com.maandhaga.dto.response.cms;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Public site configuration ({@code GET /api/v1/site/config}). Contains only values that are safe for every
 * visitor; settings that are not listed here (inventory, checkout limits, cancellation rules...) never leave the
 * server. Money values are INR with scale 2.
 */
public record SiteConfigDto(
        Brand brand,
        Theme theme,
        Announcement announcement,
        Map<String, List<MenuLink>> menus,
        Contact contact,
        Social social,
        Seo seo,
        Newsletter newsletter,
        Business business) {

    public record Brand(String name, String tagline, String logoUrl, String faviconUrl) {
    }

    public record Theme(ThemeColors colors) {
    }

    public record ThemeColors(String white, String beige, String nude, String charcoal, String muted) {
    }

    public record Announcement(boolean enabled, String text, String link) {
    }

    public record MenuLink(String label, String url, boolean openInNewTab) {
    }

    public record Contact(String email, String phone, String address) {
    }

    public record Social(String instagram, String facebook, String pinterest, String youtube, String whatsapp) {
    }

    public record Seo(String defaultTitle, String defaultDescription) {
    }

    public record Newsletter(String title, String subtitle) {
    }

    /** The public business flags: what the storefront needs to render cart, checkout and policy copy. */
    public record Business(Cod cod, Shipping shipping, Payments payments, Tax tax, Returns returns) {
    }

    public record Cod(boolean enabled, BigDecimal fee, BigDecimal maxOrderAmount) {
    }

    public record Shipping(BigDecimal freeThreshold, BigDecimal flatRate) {
    }

    public record Payments(boolean onlineEnabled) {
    }

    public record Tax(boolean pricesInclusive, BigDecimal gstRatePercent) {
    }

    public record Returns(int windowDays) {
    }
}
