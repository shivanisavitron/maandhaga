package com.maandhaga.service;

import com.maandhaga.dto.response.WishlistDto;

/**
 * The signed-in user's wishlist (one per user, created lazily by the first add). Adding and removing are
 * idempotent. Only ACTIVE products can be added (404 PRODUCT_NOT_FOUND otherwise); products that stop being ACTIVE
 * later stay stored but are hidden from the returned cards.
 */
public interface WishlistService {

    WishlistDto get();

    WishlistDto addItem(long productId);

    /** Removes the product (no error when it was not on the list). */
    WishlistDto removeItem(long productId);
}
