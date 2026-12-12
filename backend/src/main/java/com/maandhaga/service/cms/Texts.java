package com.maandhaga.service.cms;

/** Tiny string helpers shared by the CMS services. */
final class Texts {

    private Texts() {
    }

    /** Trimmed text, or null when null or blank. */
    static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
