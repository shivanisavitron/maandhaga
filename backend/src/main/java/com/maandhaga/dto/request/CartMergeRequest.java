package com.maandhaga.dto.request;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** POST cart/merge body: the guest cart kept in the browser. */
public record CartMergeRequest(
        @NotNull(message = "is required") @Size(max = 100, message = "must contain at most 100 items")
        List<@Valid @NotNull(message = "must not be null") CartItemRequest> items) {
}
