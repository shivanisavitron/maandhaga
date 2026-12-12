package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotNull;

public record WishlistItemRequest(@NotNull(message = "is required") Long productId) {
}
