package com.maandhaga.service;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Keys and built-in defaults of the editable business settings (PLAN section 4). The same defaults are seeded by
 * migration V10; {@link SiteSettingsService} falls back to {@link #DEFAULTS} when a key is missing or unusable.
 * Scalars are stored raw ("1999", "true", text); structured values (theme.colors) as JSON text.
 */
public final class SiteSettingKeys {

    public static final String SHIPPING_FREE_THRESHOLD = "shipping.freeThreshold";
    public static final String SHIPPING_FLAT_RATE = "shipping.flatRate";
    public static final String COD_ENABLED = "cod.enabled";
    public static final String COD_FEE = "cod.fee";
    public static final String COD_MAX_ORDER_AMOUNT = "cod.maxOrderAmount";
    public static final String PAYMENTS_ONLINE_ENABLED = "payments.online.enabled";
    public static final String RETURNS_WINDOW_DAYS = "returns.windowDays";
    /** Highest status up to which a customer may cancel (PENDING_PAYMENT, PLACED, CONFIRMED or PROCESSING). */
    public static final String CANCELLATION_CUSTOMER_ALLOWED_UNTIL = "cancellation.customerAllowedUntil";
    public static final String TAX_PRICES_INCLUSIVE = "tax.pricesInclusive";
    public static final String TAX_GST_RATE_PERCENT = "tax.gstRatePercent";
    public static final String CHECKOUT_MAX_QTY_PER_ITEM = "checkout.maxQtyPerItem";
    public static final String INVENTORY_LOW_STOCK_THRESHOLD = "inventory.lowStockThreshold";

    public static final String BRAND_NAME = "brand.name";
    public static final String BRAND_TAGLINE = "brand.tagline";
    public static final String BRAND_LOGO_URL = "brand.logoUrl";
    public static final String BRAND_FAVICON_URL = "brand.faviconUrl";
    /** JSON object with the palette tokens: white, beige, nude, charcoal, muted. */
    public static final String THEME_COLORS = "theme.colors";

    public static final String ANNOUNCEMENT_TEXT = "announcement.text";
    public static final String ANNOUNCEMENT_LINK = "announcement.link";
    public static final String ANNOUNCEMENT_ENABLED = "announcement.enabled";

    public static final String CONTACT_EMAIL = "contact.email";
    public static final String CONTACT_PHONE = "contact.phone";
    public static final String CONTACT_ADDRESS = "contact.address";

    public static final String SOCIAL_INSTAGRAM = "social.instagram";
    public static final String SOCIAL_FACEBOOK = "social.facebook";
    public static final String SOCIAL_PINTEREST = "social.pinterest";
    public static final String SOCIAL_YOUTUBE = "social.youtube";
    public static final String SOCIAL_WHATSAPP = "social.whatsapp";

    public static final String SEO_DEFAULT_TITLE = "seo.defaultTitle";
    public static final String SEO_DEFAULT_DESCRIPTION = "seo.defaultDescription";

    public static final String NEWSLETTER_TITLE = "newsletter.title";
    public static final String NEWSLETTER_SUBTITLE = "newsletter.subtitle";

    /** Keys whose value is a number (integer or decimal). */
    public static final java.util.Set<String> NUMERIC_KEYS = java.util.Set.of(
            SHIPPING_FREE_THRESHOLD, SHIPPING_FLAT_RATE, COD_FEE, COD_MAX_ORDER_AMOUNT, RETURNS_WINDOW_DAYS,
            TAX_GST_RATE_PERCENT, CHECKOUT_MAX_QTY_PER_ITEM, INVENTORY_LOW_STOCK_THRESHOLD);

    /** Keys whose value is "true" or "false". */
    public static final java.util.Set<String> BOOLEAN_KEYS = java.util.Set.of(
            COD_ENABLED, PAYMENTS_ONLINE_ENABLED, TAX_PRICES_INCLUSIVE, ANNOUNCEMENT_ENABLED);

    /** Keys whose value is JSON text. */
    public static final java.util.Set<String> JSON_KEYS = java.util.Set.of(THEME_COLORS);

    /** Allowed values of {@link #CANCELLATION_CUSTOMER_ALLOWED_UNTIL}. */
    public static final java.util.Set<String> CANCELLABLE_STATUSES = java.util.Set.of(
            "PENDING_PAYMENT", "PLACED", "CONFIRMED", "PROCESSING");

    /** Every known key with its default value, in display order. Immutable. */
    public static final Map<String, String> DEFAULTS;

    static {
        Map<String, String> d = new LinkedHashMap<>();
        d.put(SHIPPING_FREE_THRESHOLD, "1999");
        d.put(SHIPPING_FLAT_RATE, "99");
        d.put(COD_ENABLED, "true");
        d.put(COD_FEE, "49");
        d.put(COD_MAX_ORDER_AMOUNT, "10000");
        d.put(PAYMENTS_ONLINE_ENABLED, "false");
        d.put(RETURNS_WINDOW_DAYS, "7");
        d.put(CANCELLATION_CUSTOMER_ALLOWED_UNTIL, "PROCESSING");
        d.put(TAX_PRICES_INCLUSIVE, "true");
        d.put(TAX_GST_RATE_PERCENT, "5");
        d.put(CHECKOUT_MAX_QTY_PER_ITEM, "10");
        d.put(INVENTORY_LOW_STOCK_THRESHOLD, "5");
        d.put(BRAND_NAME, "MAANDHAGA");
        d.put(BRAND_TAGLINE, "Elegance Woven in Tradition.");
        d.put(BRAND_LOGO_URL, "/placeholders/logo.png");
        d.put(BRAND_FAVICON_URL, "/placeholders/favicon.png");
        d.put(THEME_COLORS,
                "{\"white\":\"#FFFFFF\",\"beige\":\"#F5F0E8\",\"nude\":\"#D8C3B0\",\"charcoal\":\"#252525\",\"muted\":\"#777777\"}");
        d.put(ANNOUNCEMENT_TEXT, "Free shipping on orders above ₹1,999");
        d.put(ANNOUNCEMENT_LINK, "/shop");
        d.put(ANNOUNCEMENT_ENABLED, "true");
        d.put(CONTACT_EMAIL, "care@maandhaga.example");
        d.put(CONTACT_PHONE, "+91 00000 00000");
        d.put(CONTACT_ADDRESS, "Placeholder address - update under Admin > Settings");
        d.put(SOCIAL_INSTAGRAM, "");
        d.put(SOCIAL_FACEBOOK, "");
        d.put(SOCIAL_PINTEREST, "");
        d.put(SOCIAL_YOUTUBE, "");
        d.put(SOCIAL_WHATSAPP, "");
        d.put(SEO_DEFAULT_TITLE, "MAANDHAGA | Elegance Woven in Tradition");
        d.put(SEO_DEFAULT_DESCRIPTION,
                "Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.");
        d.put(NEWSLETTER_TITLE, "Join the MAANDHAGA circle");
        d.put(NEWSLETTER_SUBTITLE, "Be the first to know about new arrivals and festive edits.");
        DEFAULTS = Collections.unmodifiableMap(d);
    }

    /** The settings group of a key: the part before the first dot ("shipping.flatRate" -> "shipping"). */
    public static String groupOf(String key) {
        int dot = key.indexOf('.');
        return dot > 0 ? key.substring(0, dot) : "general";
    }

    private SiteSettingKeys() {
    }
}
