package com.maandhaga.controller.admin;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.AdminOrderCancelRequest;
import com.maandhaga.dto.request.AdminOrderNoteRequest;
import com.maandhaga.dto.request.AdminOrderStatusRequest;
import com.maandhaga.dto.request.ShipmentRequest;
import com.maandhaga.dto.response.AdminOrderDto;
import com.maandhaga.dto.response.AdminOrderListItemDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.service.AdminOrderService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/orders")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - orders", description = "Order management (ADMIN)")
public class AdminOrderController {

    private final AdminOrderService orderService;

    public AdminOrderController(AdminOrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    @Operation(summary = "Search orders (q: order number, e-mail, name, phone; status; from/to dates), newest first")
    public ApiResponse<PageResponse<AdminOrderListItemDto>> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(orderService.list(q, status, from, to, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Order detail with items, payment, status history, shipments and customer")
    public ApiResponse<AdminOrderDto> get(@PathVariable Long id) {
        return ApiResponse.ok(orderService.get(id));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Set the status through the status machine (illegal move: 422 INVALID_STATUS_TRANSITION)")
    public ApiResponse<AdminOrderDto> updateStatus(@PathVariable Long id,
            @Valid @RequestBody AdminOrderStatusRequest request) {
        return ApiResponse.ok(orderService.updateStatus(id, request.status(), request.note()));
    }

    @PostMapping("/{id}/confirm-cod")
    @Operation(summary = "Confirm a cash-on-delivery order (PLACED to CONFIRMED)")
    public ApiResponse<AdminOrderDto> confirmCod(@PathVariable Long id,
            @Valid @RequestBody(required = false) AdminOrderNoteRequest request) {
        return ApiResponse.ok(orderService.confirmCod(id, request == null ? null : request.note()));
    }

    @PostMapping("/{id}/shipment")
    @Operation(summary = "Create the shipment (courier, tracking) and move the order from PROCESSING to SHIPPED")
    public ApiResponse<AdminOrderDto> ship(@PathVariable Long id, @Valid @RequestBody ShipmentRequest request) {
        return ApiResponse.ok(orderService.ship(id, request));
    }

    @PostMapping("/{id}/cancel")
    @Operation(summary = "Cancel an order before it ships (restocks inventory, releases the coupon)")
    public ApiResponse<AdminOrderDto> cancel(@PathVariable Long id,
            @Valid @RequestBody AdminOrderCancelRequest request) {
        return ApiResponse.ok(orderService.cancel(id, request.reason()));
    }
}
