package com.maandhaga.dto.request;

import java.math.BigDecimal;
import java.util.List;

import com.maandhaga.entity.enums.ProductStatus;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Create a product with nested variants. slug and skuBase are generated when blank; status defaults to DRAFT. */
public record ProductCreateRequest(
        @NotBlank(message = "is required") @Size(max = 200, message = "must be at most 200 characters") String name,
        @Size(max = 220, message = "must be at most 220 characters") String slug,
        @Size(max = 40, message = "must be at most 40 characters") String skuBase,
        @Size(max = 20000, message = "is too long") String description,
        @Size(max = 120, message = "must be at most 120 characters") String fabric,
        @Size(max = 10000, message = "is too long") String careInstructions,
        @NotNull(message = "is required") Long categoryId,
        @NotNull(message = "is required") @DecimalMin(value = "0.01", message = "must be greater than 0") BigDecimal mrp,
        @NotNull(message = "is required") @DecimalMin(value = "0.01", message = "must be greater than 0") BigDecimal salePrice,
        ProductStatus status,
        Boolean featured,
        Boolean festive,
        Boolean newArrival,
        @Valid List<VariantRequest> variants) {
}
