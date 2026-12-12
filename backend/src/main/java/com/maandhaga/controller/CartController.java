package com.maandhaga.controller;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ApplyCouponRequest;
import com.maandhaga.dto.request.CartItemRequest;
import com.maandhaga.dto.request.CartMergeRequest;
import com.maandhaga.dto.request.CartQuantityRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.CartDto;
import com.maandhaga.dto.response.CartMergeResultDto;
import com.maandhaga.service.CartService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/cart")
@Tag(name = "Cart", description = "The signed-in customer's persistent cart")
public class CartController {

    private final CartService cartService;

    public CartController(CartService cartService) {
        this.cartService = cartService;
    }

    @GetMapping
    @Operation(summary = "The cart with lines, availability and the server-computed price summary")
    public ApiResponse<CartDto> get() {
        return ApiResponse.ok(cartService.get());
    }

    @PostMapping("/items")
    @Operation(summary = "Add a variant (quantities merge); checks active, in stock and the per-item maximum")
    public ApiResponse<CartDto> addItem(@Valid @RequestBody CartItemRequest request) {
        return ApiResponse.ok(cartService.addItem(request));
    }

    @PatchMapping("/items/{itemId}")
    @Operation(summary = "Set the quantity of one of my cart lines (404 for other people's lines)")
    public ApiResponse<CartDto> updateItem(@PathVariable Long itemId,
            @Valid @RequestBody CartQuantityRequest request) {
        return ApiResponse.ok(cartService.updateItem(itemId, request.quantity()));
    }

    @DeleteMapping("/items/{itemId}")
    @Operation(summary = "Remove one of my cart lines (404 for other people's lines)")
    public ApiResponse<CartDto> removeItem(@PathVariable Long itemId) {
        return ApiResponse.ok(cartService.removeItem(itemId));
    }

    @PostMapping("/coupon")
    @Operation(summary = "Apply a coupon code (422 COUPON_* when it cannot be used)")
    public ApiResponse<CartDto> applyCoupon(@Valid @RequestBody ApplyCouponRequest request) {
        return ApiResponse.ok(cartService.applyCoupon(request.code()));
    }

    @DeleteMapping("/coupon")
    @Operation(summary = "Remove the applied coupon")
    public ApiResponse<CartDto> removeCoupon() {
        return ApiResponse.ok(cartService.removeCoupon());
    }

    @PostMapping("/merge")
    @Operation(summary = "Merge the guest cart after login (idempotent: max(existing, guest) per variant)")
    public ApiResponse<CartMergeResultDto> merge(@Valid @RequestBody CartMergeRequest request) {
        return ApiResponse.ok(cartService.merge(request.items()));
    }
}
