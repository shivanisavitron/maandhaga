package com.maandhaga.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.CancelOrderRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.dto.response.OrderSummaryDto;
import com.maandhaga.dto.response.OrderTrackingDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.service.OrderService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/orders")
@Tag(name = "Orders", description = "The signed-in customer's own orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    @Operation(summary = "My orders, newest first (paged, own orders only)")
    public ApiResponse<PageResponse<OrderSummaryDto>> list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.ok(orderService.listMine(page, size));
    }

    @GetMapping("/{orderNumber}")
    @Operation(summary = "One of my orders with items, address snapshot and totals (404 for other people's orders)")
    public ApiResponse<OrderDto> get(@PathVariable String orderNumber) {
        return ApiResponse.ok(orderService.getMine(orderNumber));
    }

    @GetMapping("/{orderNumber}/tracking")
    @Operation(summary = "Status timeline and shipment of one of my orders")
    public ApiResponse<OrderTrackingDto> tracking(@PathVariable String orderNumber) {
        return ApiResponse.ok(orderService.trackingMine(orderNumber));
    }

    @PostMapping("/{orderNumber}/cancel")
    @Operation(summary = "Cancel my order while cancellation.customerAllowedUntil permits (restocks, releases the coupon)")
    public ApiResponse<OrderDto> cancel(@PathVariable String orderNumber,
            @Valid @RequestBody(required = false) CancelOrderRequest request) {
        return ApiResponse.ok(orderService.cancelMine(orderNumber, request == null ? null : request.reason()));
    }
}
