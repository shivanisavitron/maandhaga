package com.maandhaga.dto.request;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A new variant (size + colour) with its initial stock. sku is generated when blank. */
public record VariantRequest(
        @NotNull(message = "is required") Long sizeId,
        @NotNull(message = "is required") Long colorId,
        @Size(max = 60, message = "must be at most 60 characters") String sku,
        @DecimalMin(value = "0.01", message = "must be greater than 0") BigDecimal priceOverride,
        Boolean active,
        @Min(value = 0, message = "must be 0 or more") Integer initialStock,
        @Min(value = 0, message = "must be 0 or more") Integer lowStockThreshold) {
}
