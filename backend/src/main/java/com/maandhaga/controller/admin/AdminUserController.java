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

import com.maandhaga.dto.request.AdminResetPasswordRequest;
import com.maandhaga.dto.request.ChangeUserRoleRequest;
import com.maandhaga.dto.request.ChangeUserStatusRequest;
import com.maandhaga.dto.request.CreateAdminUserRequest;
import com.maandhaga.dto.response.AdminUserDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.AdminUserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin users", description = "Staff and customer account management (SUPER_ADMIN only)")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    @Operation(summary = "List users (search q, filter role/status, paged)")
    @GetMapping
    public ApiResponse<PageResponse<AdminUserDto>> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) RoleName role,
            @RequestParam(required = false) UserStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(adminUserService.list(q, role, status, page, size));
    }

    @Operation(summary = "Get one user")
    @GetMapping("/{id}")
    public ApiResponse<AdminUserDto> get(@PathVariable long id) {
        return ApiResponse.ok(adminUserService.get(id));
    }

    @Operation(summary = "Create an ADMIN user")
    @PostMapping
    public ResponseEntity<ApiResponse<AdminUserDto>> create(@Valid @RequestBody CreateAdminUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(adminUserService.createAdmin(request)));
    }

    @Operation(summary = "Change a user's role (not your own; the last SUPER_ADMIN is protected)")
    @PatchMapping("/{id}/role")
    public ApiResponse<AdminUserDto> changeRole(@PathVariable long id,
            @Valid @RequestBody ChangeUserRoleRequest request) {
        return ApiResponse.ok(adminUserService.changeRole(CurrentUser.requireId(), id, request.role()));
    }

    @Operation(summary = "Block or unblock a user (blocking revokes all sessions)")
    @PatchMapping("/{id}/status")
    public ApiResponse<AdminUserDto> changeStatus(@PathVariable long id,
            @Valid @RequestBody ChangeUserStatusRequest request) {
        return ApiResponse.ok(adminUserService.changeStatus(CurrentUser.requireId(), id, request.status()));
    }

    @Operation(summary = "Set a new password for a user (revokes all their sessions)")
    @PostMapping("/{id}/reset-password")
    public ApiResponse<Void> resetPassword(@PathVariable long id,
            @Valid @RequestBody AdminResetPasswordRequest request) {
        adminUserService.resetPassword(id, request.newPassword());
        return ApiResponse.ok();
    }
}
