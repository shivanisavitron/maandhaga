package com.maandhaga.service.cms;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.dto.response.cms.SiteConfigDto.ThemeColors;
import com.maandhaga.dto.response.cms.ThemeDto;
import com.maandhaga.service.SiteSettingKeys;

/** Palette parsing and WCAG 2.x contrast maths (no state, no Spring). */
public final class ThemePalette {

    public static final BigDecimal AA_NORMAL_TEXT = new BigDecimal("4.5");
    private static final Pattern HEX = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private ThemePalette() {
    }

    public static boolean isHex(String value) {
        return value != null && HEX.matcher(value).matches();
    }

    /** The built-in palette from {@link SiteSettingKeys#DEFAULTS}. */
    public static ThemeColors defaults() {
        try {
            return fromJson(MAPPER.readTree(SiteSettingKeys.DEFAULTS.get(SiteSettingKeys.THEME_COLORS)), null);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid default palette", e);
        }
    }

    /** Reads the five tokens; a missing or malformed token falls back to the default palette. */
    public static ThemeColors fromJson(JsonNode node, ThemeColors fallback) {
        ThemeColors def = fallback != null ? fallback : new ThemeColors("#FFFFFF", "#F5F0E8", "#D8C3B0", "#252525", "#777777");
        if (node == null || !node.isObject()) {
            return def;
        }
        return new ThemeColors(
                token(node, "white", def.white()),
                token(node, "beige", def.beige()),
                token(node, "nude", def.nude()),
                token(node, "charcoal", def.charcoal()),
                token(node, "muted", def.muted()));
    }

    private static String token(JsonNode node, String name, String fallback) {
        JsonNode v = node.get(name);
        return v != null && v.isTextual() && isHex(v.asText()) ? v.asText().toUpperCase() : fallback;
    }

    /** Compact JSON text of the palette in the stored form (upper-case hex, fixed key order). */
    public static String toJson(ThemeColors c) {
        return "{\"white\":\"" + c.white().toUpperCase() + "\",\"beige\":\"" + c.beige().toUpperCase()
                + "\",\"nude\":\"" + c.nude().toUpperCase() + "\",\"charcoal\":\"" + c.charcoal().toUpperCase()
                + "\",\"muted\":\"" + c.muted().toUpperCase() + "\"}";
    }

    public static ThemeDto.Contrast contrast(ThemeColors c) {
        BigDecimal charcoalWhite = ratio(c.charcoal(), c.white());
        BigDecimal charcoalBeige = ratio(c.charcoal(), c.beige());
        boolean aa = charcoalWhite.compareTo(AA_NORMAL_TEXT) >= 0 && charcoalBeige.compareTo(AA_NORMAL_TEXT) >= 0;
        return new ThemeDto.Contrast(charcoalWhite, charcoalBeige, ratio(c.muted(), c.white()),
                ratio(c.muted(), c.beige()), AA_NORMAL_TEXT, aa);
    }

    /** WCAG contrast ratio of two #RRGGBB colours, rounded to 2 decimals (1.00 to 21.00). */
    public static BigDecimal ratio(String hexA, String hexB) {
        double a = luminance(hexA);
        double b = luminance(hexB);
        double hi = Math.max(a, b);
        double lo = Math.min(a, b);
        return BigDecimal.valueOf((hi + 0.05) / (lo + 0.05)).setScale(2, RoundingMode.HALF_UP);
    }

    static double luminance(String hex) {
        int rgb = Integer.parseInt(hex.substring(1), 16);
        double r = channel((rgb >> 16) & 0xFF);
        double g = channel((rgb >> 8) & 0xFF);
        double b = channel(rgb & 0xFF);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    private static double channel(int value) {
        double c = value / 255.0;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
}
