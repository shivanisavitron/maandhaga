package com.maandhaga.controller.admin;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.CouponEnabledRequest;
import com.maandhaga.dto.request.CouponRequest;
import com.maandhaga.dto.response.AdminCouponDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.service.AdminCouponService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/coupons")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - coupons", description = "Coupon management (ADMIN)")
public class AdminCouponController {

    private final AdminCouponService couponService;

    public AdminCouponController(AdminCouponService couponService) {
        this.couponService = couponService;
    }

    @GetMapping
    @Operation(summary = "List coupons with usage counts (search q on code/description, filter enabled, paged)")
    public ApiResponse<PageResponse<AdminCouponDto>> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean enabled, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(couponService.list(q, enabled, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "One coupon")
    public ApiResponse<AdminCouponDto> get(@PathVariable Long id) {
        return ApiResponse.ok(couponService.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a coupon (code is upper-cased; 409 COUPON_CODE_EXISTS)")
    public ApiResponse<AdminCouponDto> create(@Valid @RequestBody CouponRequest request) {
        return ApiResponse.ok(couponService.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Replace a coupon's settings (usage count is kept)")
    public ApiResponse<AdminCouponDto> update(@PathVariable Long id, @Valid @RequestBody CouponRequest request) {
        return ApiResponse.ok(couponService.update(id, request));
    }

    @PatchMapping("/{id}/enabled")
    @Operation(summary = "Enable or disable a coupon")
    public ApiResponse<AdminCouponDto> setEnabled(@PathVariable Long id,
            @Valid @RequestBody CouponEnabledRequest request) {
        return ApiResponse.ok(couponService.setEnabled(id, request.enabled()));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a coupon (409 COUPON_IN_USE when it has usage: disable it instead)")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        couponService.delete(id);
        return ApiResponse.ok();
    }
}
