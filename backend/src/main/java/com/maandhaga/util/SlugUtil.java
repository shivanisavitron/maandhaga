package com.maandhaga.util;

import java.text.Normalizer;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/** URL slugs: lower-case ASCII letters and digits separated by single hyphens. */
public final class SlugUtil {

    public static final int MAX_LENGTH = 180;
    private static final String FALLBACK = "item";
    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]+");

    private SlugUtil() {
    }

    /** "Accessories &amp; Jewellery" becomes "accessories-jewellery"; blank input becomes "item". */
    public static String slugify(String input) {
        if (input == null) {
            return FALLBACK;
        }
        String s = Normalizer.normalize(input.trim(), Normalizer.Form.NFD);
        s = DIACRITICS.matcher(s).replaceAll("");
        s = s.toLowerCase(Locale.ROOT).replace("'", "").replace("’", "");
        s = NON_ALNUM.matcher(s).replaceAll("-");
        s = trimHyphens(s);
        if (s.length() > MAX_LENGTH) {
            s = trimHyphens(s.substring(0, MAX_LENGTH));
        }
        return s.isEmpty() ? FALLBACK : s;
    }

    /**
     * Slugifies and appends -2, -3, ... until {@code exists} reports the slug as free.
     * {@code exists} is typically a repository lookup; callers must still rely on the DB unique constraint.
     */
    public static String uniqueSlug(String input, Predicate<String> exists) {
        String base = slugify(input);
        String candidate = base;
        int n = 2;
        while (exists.test(candidate)) {
            String suffix = "-" + n++;
            int room = Math.max(1, MAX_LENGTH + 10 - suffix.length());
            candidate = (base.length() > room ? base.substring(0, room) : base) + suffix;
        }
        return candidate;
    }

    private static String trimHyphens(String s) {
        int start = 0;
        int end = s.length();
        while (start < end && s.charAt(start) == '-') {
            start++;
        }
        while (end > start && s.charAt(end - 1) == '-') {
            end--;
        }
        return s.substring(start, end);
    }
}
