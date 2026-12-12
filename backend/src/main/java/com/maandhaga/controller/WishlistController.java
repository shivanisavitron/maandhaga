package com.maandhaga.controller;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.WishlistItemRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.WishlistDto;
import com.maandhaga.service.WishlistService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/wishlist")
@Tag(name = "Wishlist", description = "The signed-in customer's wishlist")
public class WishlistController {

    private final WishlistService wishlistService;

    public WishlistController(WishlistService wishlistService) {
        this.wishlistService = wishlistService;
    }

    @GetMapping
    @Operation(summary = "My wishlist as product cards, newest first")
    public ApiResponse<WishlistDto> get() {
        return ApiResponse.ok(wishlistService.get());
    }

    @PostMapping("/items")
    @Operation(summary = "Add a product (idempotent; 404 PRODUCT_NOT_FOUND unless ACTIVE)")
    public ApiResponse<WishlistDto> add(@Valid @RequestBody WishlistItemRequest request) {
        return ApiResponse.ok(wishlistService.addItem(request.productId()));
    }

    @DeleteMapping("/items/{productId}")
    @Operation(summary = "Remove a product (idempotent)")
    public ApiResponse<WishlistDto> remove(@PathVariable Long productId) {
        return ApiResponse.ok(wishlistService.removeItem(productId));
    }
}
