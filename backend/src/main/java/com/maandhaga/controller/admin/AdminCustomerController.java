package com.maandhaga.controller.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ChangeUserStatusRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminCustomerDetailDto;
import com.maandhaga.dto.response.adminops.AdminCustomerListItemDto;
import com.maandhaga.dto.response.adminops.AdminCustomerOrderDto;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.adminops.AdminCustomerService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/customers")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - customers", description = "Customer accounts (ADMIN); staff accounts are not listed here")
public class AdminCustomerController {

    private final AdminCustomerService customers;

    public AdminCustomerController(AdminCustomerService customers) {
        this.customers = customers;
    }

    @GetMapping
    @Operation(summary = "List customers (q on name/email/phone, status, sort=createdAt|name|email|lastLoginAt[,asc|desc], paged)")
    public ApiResponse<PageResponse<AdminCustomerListItemDto>> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) UserStatus status, @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(customers.list(q, status, sort, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Customer profile with addresses, order count, lifetime value and last order (404 CUSTOMER_NOT_FOUND)")
    public ApiResponse<AdminCustomerDetailDto> get(@PathVariable long id) {
        return ApiResponse.ok(customers.get(id));
    }

    @GetMapping("/{id}/orders")
    @Operation(summary = "The customer's orders, newest first (optional status filter, paged)")
    public ApiResponse<PageResponse<AdminCustomerOrderDto>> orders(@PathVariable long id,
            @RequestParam(required = false) OrderStatus status, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(customers.orders(id, status, page, size));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Block or unblock a customer (blocking revokes all refresh tokens; 422 for yourself, a super admin or a non-customer)")
    public ApiResponse<AdminCustomerDetailDto> setStatus(@PathVariable long id,
            @Valid @RequestBody ChangeUserStatusRequest request) {
        return ApiResponse.ok(customers.setStatus(CurrentUser.requireId(), id, request.status()));
    }
}
