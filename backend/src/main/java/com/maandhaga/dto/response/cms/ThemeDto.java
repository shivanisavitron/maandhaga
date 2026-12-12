package com.maandhaga.dto.response.cms;

import java.math.BigDecimal;

/**
 * The palette plus WCAG 2.x contrast ratios so the editor can warn about unreadable combinations.
 * {@code passesAA} refers to normal body text (ratio of at least 4.5) of charcoal text on white AND beige.
 */
public record ThemeDto(SiteConfigDto.ThemeColors colors, Contrast contrast) {

    public record Contrast(BigDecimal charcoalOnWhite, BigDecimal charcoalOnBeige, BigDecimal mutedOnWhite,
            BigDecimal mutedOnBeige, BigDecimal minimumRecommended, boolean passesAA) {
    }
}
