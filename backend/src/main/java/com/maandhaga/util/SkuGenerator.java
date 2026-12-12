package com.maandhaga.util;

import java.security.SecureRandom;
import java.util.Locale;

/**
 * SKU helpers. Product base: {@code MD-KUR-7K3QX9}; variant SKU: {@code MD-KUR-7K3QX9-M-MAROON}.
 * The random part avoids ambiguous characters (0/O, 1/I). Uniqueness is enforced by the DB; callers retry on collision.
 */
public final class SkuGenerator {

    private static final String PREFIX = "MD";
    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int RANDOM_LENGTH = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    private SkuGenerator() {
    }

    /** New product SKU base; {@code categoryOrName} contributes a 3-letter code (ignored when it has no letters). */
    public static String productBase(String categoryOrName) {
        StringBuilder sb = new StringBuilder(PREFIX).append('-');
        String code = letters(categoryOrName, 3);
        if (!code.isEmpty()) {
            sb.append(code).append('-');
        }
        for (int i = 0; i < RANDOM_LENGTH; i++) {
            sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    /** Deterministic variant SKU from the product base, size label and colour name. */
    public static String variantSku(String skuBase, String sizeLabel, String colorName) {
        StringBuilder sb = new StringBuilder(skuBase == null ? PREFIX : skuBase.trim().toUpperCase(Locale.ROOT));
        String size = alnum(sizeLabel, 6);
        String color = alnum(colorName, 12);
        if (!size.isEmpty()) {
            sb.append('-').append(size);
        }
        if (!color.isEmpty()) {
            sb.append('-').append(color);
        }
        return sb.toString();
    }

    private static String letters(String s, int max) {
        if (s == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (char c : s.toUpperCase(Locale.ROOT).toCharArray()) {
            if (c >= 'A' && c <= 'Z') {
                sb.append(c);
                if (sb.length() == max) {
                    break;
                }
            }
        }
        return sb.toString();
    }

    private static String alnum(String s, int max) {
        if (s == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (char c : s.toUpperCase(Locale.ROOT).toCharArray()) {
            if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) {
                sb.append(c);
                if (sb.length() == max) {
                    break;
                }
            }
        }
        return sb.toString();
    }
}
