package com.maandhaga.dto.request;

/** One line fed to {@code PricingService}: a variant and a quantity. The client never sends prices. */
public record PricingLine(Long variantId, int quantity) {
}
