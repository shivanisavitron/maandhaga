package com.maandhaga.dto.request;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/**
 * Full replacement of the editable variant fields: a null priceOverride clears the override, a null
 * lowStockThreshold falls back to the global setting, a null sku keeps the current one, a null active keeps it.
 */
public record VariantUpdateRequest(
        @Size(max = 60, message = "must be at most 60 characters") String sku,
        @DecimalMin(value = "0.01", message = "must be greater than 0") BigDecimal priceOverride,
        Boolean active,
        @Min(value = 0, message = "must be 0 or more") Integer lowStockThreshold) {
}
