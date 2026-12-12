package com.maandhaga.dto.response;

import java.util.List;

/** The signed-in user's wishlist as product cards, newest first. Products that are no longer ACTIVE are left out. */
public record WishlistDto(List<ProductCardDto> items, int count) {
}
