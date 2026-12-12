package com.maandhaga.controller.admin;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.AdminRefundActionRequest;
import com.maandhaga.dto.request.RefundCreateRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.RefundDto;
import com.maandhaga.entity.enums.RefundStatus;
import com.maandhaga.service.RefundService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/refunds")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - refunds", description = "Refund workflow for returns and cancelled prepaid orders (ADMIN)")
public class AdminRefundController {

    private final RefundService refundService;

    public AdminRefundController(RefundService refundService) {
        this.refundService = refundService;
    }

    @GetMapping
    @Operation(summary = "Refunds (status, returnId, q: order number / customer), newest first")
    public ApiResponse<PageResponse<RefundDto>> list(@RequestParam(required = false) RefundStatus status,
            @RequestParam(required = false) Long returnId, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(refundService.list(status, returnId, q, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "One refund with its payment and what is still refundable")
    public ApiResponse<RefundDto> get(@PathVariable long id) {
        return ApiResponse.ok(refundService.get(id));
    }

    @PostMapping
    @Operation(summary = "Open a refund for a received return or a cancelled prepaid order (never above what is "
            + "still refundable, never twice for one return)")
    public ResponseEntity<ApiResponse<RefundDto>> create(@Valid @RequestBody RefundCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(refundService.create(request)));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Move a refund along REQUESTED, APPROVED, PROCESSING, REFUNDED or FAILED")
    public ApiResponse<RefundDto> update(@PathVariable long id, @Valid @RequestBody AdminRefundActionRequest request) {
        return ApiResponse.ok(refundService.update(id, request));
    }
}
