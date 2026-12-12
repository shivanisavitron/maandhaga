package com.maandhaga.dto.request.cms;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Replaces the membership of a collection: exactly these products, in this order (an empty list clears it). */
public record CollectionProductsRequest(@NotNull @Size(max = 500) List<@NotNull Long> productIds) {
}
