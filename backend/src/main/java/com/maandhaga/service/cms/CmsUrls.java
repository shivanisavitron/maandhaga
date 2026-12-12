package com.maandhaga.service.cms;

import java.net.URI;
import java.net.URISyntaxException;

/**
 * URL rules of the CMS. Image fields accept only {@code /media/...} or {@code /placeholders/...} paths (no
 * traversal) or {@code https://} URLs; link fields additionally accept any other site-relative path,
 * {@code mailto:} and {@code tel:}. Never {@code //host}, {@code javascript:}, {@code data:}.
 */
public final class CmsUrls {

    public static final int MAX_LENGTH = 500;

    private CmsUrls() {
    }

    public static boolean isMediaUrl(String value) {
        String s = clean(value);
        if (s == null) {
            return false;
        }
        if (s.startsWith("/media/") || s.startsWith("/placeholders/")) {
            return isSafePath(s);
        }
        return isHttps(s);
    }

    public static boolean isLinkUrl(String value) {
        String s = clean(value);
        if (s == null) {
            return false;
        }
        if (s.startsWith("/")) {
            return isSafePath(s);
        }
        if (s.equals("#")) {
            return true;
        }
        String lower = s.toLowerCase(java.util.Locale.ROOT);
        if (lower.startsWith("mailto:")) {
            return s.length() > "mailto:".length();
        }
        if (lower.startsWith("tel:")) {
            return s.length() > "tel:".length();
        }
        return isHttps(s);
    }

    /** A site-relative path: starts with a single slash, no traversal, backslash or protocol-relative form. */
    private static boolean isSafePath(String s) {
        return s.startsWith("/") && !s.startsWith("//") && !s.contains("..") && !s.contains("\\")
                && !s.contains("//");
    }

    private static boolean isHttps(String s) {
        try {
            URI uri = new URI(s);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && !uri.getHost().isBlank();
        } catch (URISyntaxException e) {
            return false;
        }
    }

    /** Trimmed value, or null when blank, too long or containing whitespace/control characters. */
    private static String clean(String value) {
        if (value == null) {
            return null;
        }
        String s = value.trim();
        if (s.isEmpty() || s.length() > MAX_LENGTH) {
            return null;
        }
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c <= 0x20 || c == 0x7F) {
                return null;
            }
        }
        return s;
    }
}
