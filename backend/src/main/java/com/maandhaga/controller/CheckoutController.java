package com.maandhaga.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.CheckoutQuoteRequest;
import com.maandhaga.dto.request.CheckoutRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.CheckoutQuoteDto;
import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.service.CheckoutService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/checkout")
@Tag(name = "Checkout", description = "Price quote and order placement for the signed-in customer's cart")
public class CheckoutController {

    public static final String IDEMPOTENCY_HEADER = "Idempotency-Key";

    private final CheckoutService checkoutService;

    public CheckoutController(CheckoutService checkoutService) {
        this.checkoutService = checkoutService;
    }

    @PostMapping("/quote")
    @Operation(summary = "Server-computed totals of my cart for an address and payment method (no client prices)")
    public ApiResponse<CheckoutQuoteDto> quote(@RequestBody(required = false) CheckoutQuoteRequest request) {
        return ApiResponse.ok(checkoutService.quote(request));
    }

    @PostMapping
    @Operation(summary = "Place the order for my cart (COD). 201 with the order; 200 when an Idempotency-Key replays "
            + "an earlier order. 422 with a business code when the cart cannot be ordered")
    public ResponseEntity<ApiResponse<OrderDto>> checkout(
            @Parameter(description = "Optional client key (1-100 chars of letters, digits, . _ : -); a repeat returns the first order")
            @RequestHeader(value = IDEMPOTENCY_HEADER, required = false) String idempotencyKey,
            @Valid @RequestBody CheckoutRequest request) {
        CheckoutService.CheckoutResult result = checkoutService.checkout(request, idempotencyKey);
        return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(ApiResponse.ok(result.order()));
    }
}
