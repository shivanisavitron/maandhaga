package com.maandhaga.service.cms;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.service.SiteSettingKeys;

/**
 * Metadata of every editable setting: its type, bounds and label. Drives both the per-key validation of the
 * settings editor and the type information returned to it. A key that is not listed here cannot be written.
 */
public final class SettingDefinitions {

    public enum Type { NUMBER, INTEGER, BOOLEAN, TEXT, EMAIL, MEDIA_URL, LINK_URL, SOCIAL_URL, ENUM, JSON }

    /** Static description of one setting. {@code required} means a blank text value is rejected. */
    public record Def(String key, String label, Type type, BigDecimal min, BigDecimal max, Integer maxLength,
            boolean required, List<String> options, boolean publicValue) {
    }

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Set<String> PALETTE_TOKENS = Set.of("white", "beige", "nude", "charcoal", "muted");

    private static final Map<String, Def> DEFS;
    private static final Map<String, String> GROUP_LABELS;

    static {
        Map<String, Def> d = new LinkedHashMap<>();
        number(d, SiteSettingKeys.SHIPPING_FREE_THRESHOLD, "Free shipping above (INR)", "0", "1000000", true);
        number(d, SiteSettingKeys.SHIPPING_FLAT_RATE, "Flat shipping rate (INR)", "0", "100000", true);
        bool(d, SiteSettingKeys.COD_ENABLED, "Cash on delivery enabled", true);
        number(d, SiteSettingKeys.COD_FEE, "Cash on delivery fee (INR)", "0", "100000", true);
        number(d, SiteSettingKeys.COD_MAX_ORDER_AMOUNT, "Cash on delivery maximum order amount (INR)", "1", "10000000", true);
        bool(d, SiteSettingKeys.PAYMENTS_ONLINE_ENABLED, "Online payments enabled", true);
        integer(d, SiteSettingKeys.RETURNS_WINDOW_DAYS, "Return window (days)", 0, 365, true);
        d.put(SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL, new Def(
                SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL, "Customer may cancel up to status", Type.ENUM,
                null, null, null, true, List.of("PENDING_PAYMENT", "PLACED", "CONFIRMED", "PROCESSING"), false));
        bool(d, SiteSettingKeys.TAX_PRICES_INCLUSIVE, "Prices include GST", true);
        number(d, SiteSettingKeys.TAX_GST_RATE_PERCENT, "GST rate (%)", "0", "100", true);
        integer(d, SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM, "Maximum quantity per item", 1, 99, false);
        integer(d, SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD, "Low stock threshold", 0, 100000, false);

        text(d, SiteSettingKeys.BRAND_NAME, "Brand name", 100, true, true);
        text(d, SiteSettingKeys.BRAND_TAGLINE, "Brand tagline", 200, false, true);
        url(d, SiteSettingKeys.BRAND_LOGO_URL, "Logo image", Type.MEDIA_URL, true);
        url(d, SiteSettingKeys.BRAND_FAVICON_URL, "Favicon image", Type.MEDIA_URL, true);
        d.put(SiteSettingKeys.THEME_COLORS, new Def(SiteSettingKeys.THEME_COLORS, "Theme colours", Type.JSON,
                null, null, null, true, null, true));

        bool(d, SiteSettingKeys.ANNOUNCEMENT_ENABLED, "Announcement bar enabled", true);
        text(d, SiteSettingKeys.ANNOUNCEMENT_TEXT, "Announcement text", 200, false, true);
        url(d, SiteSettingKeys.ANNOUNCEMENT_LINK, "Announcement link", Type.LINK_URL, false);

        d.put(SiteSettingKeys.CONTACT_EMAIL, new Def(SiteSettingKeys.CONTACT_EMAIL, "Contact e-mail", Type.EMAIL,
                null, null, 190, true, null, true));
        text(d, SiteSettingKeys.CONTACT_PHONE, "Contact phone", 30, false, true);
        text(d, SiteSettingKeys.CONTACT_ADDRESS, "Contact address", 500, false, true);

        url(d, SiteSettingKeys.SOCIAL_INSTAGRAM, "Instagram URL", Type.SOCIAL_URL, false);
        url(d, SiteSettingKeys.SOCIAL_FACEBOOK, "Facebook URL", Type.SOCIAL_URL, false);
        url(d, SiteSettingKeys.SOCIAL_PINTEREST, "Pinterest URL", Type.SOCIAL_URL, false);
        url(d, SiteSettingKeys.SOCIAL_YOUTUBE, "YouTube URL", Type.SOCIAL_URL, false);
        url(d, SiteSettingKeys.SOCIAL_WHATSAPP, "WhatsApp URL", Type.SOCIAL_URL, false);

        text(d, SiteSettingKeys.SEO_DEFAULT_TITLE, "Default page title", 120, true, true);
        text(d, SiteSettingKeys.SEO_DEFAULT_DESCRIPTION, "Default meta description", 320, false, true);
        text(d, SiteSettingKeys.NEWSLETTER_TITLE, "Newsletter title", 120, false, true);
        text(d, SiteSettingKeys.NEWSLETTER_SUBTITLE, "Newsletter subtitle", 250, false, true);
        DEFS = Collections.unmodifiableMap(d);

        Map<String, String> g = new LinkedHashMap<>();
        g.put("shipping", "Shipping");
        g.put("cod", "Cash on delivery");
        g.put("payments", "Payments");
        g.put("returns", "Returns");
        g.put("cancellation", "Cancellation");
        g.put("tax", "Tax");
        g.put("checkout", "Checkout");
        g.put("inventory", "Inventory");
        g.put("brand", "Brand");
        g.put("theme", "Theme");
        g.put("announcement", "Announcement bar");
        g.put("contact", "Contact");
        g.put("social", "Social links");
        g.put("seo", "SEO defaults");
        g.put("newsletter", "Newsletter");
        GROUP_LABELS = Collections.unmodifiableMap(g);
    }

    private SettingDefinitions() {
    }

    public static Map<String, Def> all() {
        return DEFS;
    }

    public static Def get(String key) {
        return DEFS.get(key);
    }

    public static Map<String, String> groupLabels() {
        return GROUP_LABELS;
    }

    /** The result of checking one value: either a canonical stored string or an error message. */
    public record Checked(String value, String error) {
        static Checked ok(String value) {
            return new Checked(value, null);
        }

        static Checked fail(String error) {
            return new Checked(null, error);
        }
    }

    /** Validates {@code node} for {@code def} and returns the canonical string that is stored. */
    public static Checked check(Def def, JsonNode node) {
        boolean absent = node == null || node.isNull() || node.isMissingNode();
        switch (def.type()) {
            case NUMBER, INTEGER -> {
                return number(def, node, absent);
            }
            case BOOLEAN -> {
                if (!absent && node.isBoolean()) {
                    return Checked.ok(String.valueOf(node.booleanValue()));
                }
                if (!absent && node.isTextual()) {
                    String t = node.asText().trim();
                    if (t.equalsIgnoreCase("true") || t.equalsIgnoreCase("false")) {
                        return Checked.ok(t.toLowerCase());
                    }
                }
                return Checked.fail("Must be true or false");
            }
            case ENUM -> {
                String t = absent || !node.isTextual() ? "" : node.asText().trim();
                return def.options().contains(t) ? Checked.ok(t)
                        : Checked.fail("Must be one of " + def.options());
            }
            case JSON -> {
                return theme(node);
            }
            default -> {
                return text(def, node, absent);
            }
        }
    }

    private static Checked number(Def def, JsonNode node, boolean absent) {
        if (absent || !(node.isNumber() || node.isTextual())) {
            return Checked.fail("Must be a number");
        }
        BigDecimal v;
        try {
            v = new BigDecimal(node.isNumber() ? node.decimalValue().toPlainString() : node.asText().trim());
        } catch (NumberFormatException e) {
            return Checked.fail("Must be a number");
        }
        if (def.type() == Type.INTEGER) {
            if (v.stripTrailingZeros().scale() > 0) {
                return Checked.fail("Must be a whole number");
            }
        } else if (v.stripTrailingZeros().scale() > 2) {
            return Checked.fail("Must have at most 2 decimal places");
        }
        if (def.min() != null && v.compareTo(def.min()) < 0) {
            return Checked.fail("Must be at least " + def.min().toPlainString());
        }
        if (def.max() != null && v.compareTo(def.max()) > 0) {
            return Checked.fail("Must be at most " + def.max().toPlainString());
        }
        if (def.type() == Type.INTEGER) {
            return Checked.ok(v.toBigIntegerExact().toString());
        }
        return Checked.ok(v.signum() == 0 ? "0" : v.stripTrailingZeros().toPlainString());
    }

    private static Checked text(Def def, JsonNode node, boolean absent) {
        if (!absent && !node.isValueNode()) {
            return Checked.fail("Must be text");
        }
        String s = absent ? "" : node.asText().trim();
        if (s.isEmpty()) {
            return def.required() ? Checked.fail("Must not be blank") : Checked.ok("");
        }
        int max = def.maxLength() != null ? def.maxLength() : CmsUrls.MAX_LENGTH;
        if (s.length() > max) {
            return Checked.fail("Must be at most " + max + " characters");
        }
        switch (def.type()) {
            case EMAIL -> {
                if (!EMAIL.matcher(s).matches()) {
                    return Checked.fail("Must be a valid e-mail address");
                }
            }
            case MEDIA_URL -> {
                if (!CmsUrls.isMediaUrl(s)) {
                    return Checked.fail("Must be a /media or /placeholders path, or an https URL");
                }
            }
            case LINK_URL -> {
                if (!CmsUrls.isLinkUrl(s)) {
                    return Checked.fail("Must be a site path starting with /, or an https URL");
                }
            }
            case SOCIAL_URL -> {
                if (!s.regionMatches(true, 0, "https://", 0, 8) || !CmsUrls.isLinkUrl(s)) {
                    return Checked.fail("Must be an https URL");
                }
            }
            default -> {
                // plain text: nothing more to check
            }
        }
        return Checked.ok(s);
    }

    private static Checked theme(JsonNode node) {
        if (node == null || !node.isObject()) {
            return Checked.fail("Must be an object with the tokens white, beige, nude, charcoal and muted");
        }
        for (String name : (Iterable<String>) node::fieldNames) {
            if (!PALETTE_TOKENS.contains(name)) {
                return Checked.fail("Unknown colour token: " + name);
            }
        }
        for (String name : PALETTE_TOKENS) {
            JsonNode v = node.get(name);
            if (v == null || !v.isTextual() || !ThemePalette.isHex(v.asText())) {
                return Checked.fail("Colour token '" + name + "' must be a hex colour such as #252525");
            }
        }
        return Checked.ok(ThemePalette.toJson(ThemePalette.fromJson(node, null)));
    }

    // ---- registry helpers -----------------------------------------------------------------------------------

    private static void number(Map<String, Def> d, String key, String label, String min, String max, boolean pub) {
        d.put(key, new Def(key, label, Type.NUMBER, new BigDecimal(min), new BigDecimal(max), null, true, null, pub));
    }

    private static void integer(Map<String, Def> d, String key, String label, int min, int max, boolean pub) {
        d.put(key, new Def(key, label, Type.INTEGER, BigDecimal.valueOf(min), BigDecimal.valueOf(max), null, true,
                null, pub));
    }

    private static void bool(Map<String, Def> d, String key, String label, boolean pub) {
        d.put(key, new Def(key, label, Type.BOOLEAN, null, null, null, true, null, pub));
    }

    private static void text(Map<String, Def> d, String key, String label, int maxLength, boolean required,
            boolean pub) {
        d.put(key, new Def(key, label, Type.TEXT, null, null, maxLength, required, null, pub));
    }

    private static void url(Map<String, Def> d, String key, String label, Type type, boolean required) {
        d.put(key, new Def(key, label, type, null, null, CmsUrls.MAX_LENGTH, required, null, true));
    }
}
