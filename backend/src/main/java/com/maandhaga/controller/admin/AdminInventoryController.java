package com.maandhaga.controller.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.InventoryAdjustRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.dto.response.InventoryMovementDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.service.InventoryAdminService;
import com.maandhaga.service.InventoryService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/inventory")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - inventory", description = "Stock levels, adjustments and the movement ledger (ADMIN)")
public class AdminInventoryController {

    private final InventoryAdminService adminService;
    private final InventoryService inventoryService;

    public AdminInventoryController(InventoryAdminService adminService, InventoryService inventoryService) {
        this.adminService = adminService;
        this.inventoryService = inventoryService;
    }

    @GetMapping
    @Operation(summary = "Inventory per variant (search product/SKU, lowStock filter, paged)")
    public ApiResponse<PageResponse<InventoryDto>> list(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean lowStock,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(adminService.list(q, lowStock, page, size));
    }

    @GetMapping("/low-stock")
    @Operation(summary = "Active variants at or below their low-stock threshold, lowest first")
    public ApiResponse<PageResponse<InventoryDto>> lowStock(
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(adminService.lowStock(page, size));
    }

    @PatchMapping("/{variantId}")
    @Operation(summary = "Adjust on-hand stock by a delta with a mandatory reason")
    public ApiResponse<InventoryDto> adjust(@PathVariable Long variantId,
            @Valid @RequestBody InventoryAdjustRequest request) {
        return ApiResponse.ok(inventoryService.adjust(variantId, request.delta(), request.reason()));
    }

    @GetMapping("/{variantId}/movements")
    @Operation(summary = "Movement history of a variant, newest first")
    public ApiResponse<PageResponse<InventoryMovementDto>> movements(@PathVariable Long variantId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(adminService.movements(variantId, page, size));
    }
}
