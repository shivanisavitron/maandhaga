package com.maandhaga.controller.admin.cms;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.MenuItemRequest;
import com.maandhaga.dto.request.cms.MenuReorderRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.MenuItemDto;
import com.maandhaga.entity.enums.MenuGroup;
import com.maandhaga.service.cms.MenuAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/menus")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS menus", description = "Header, footer and social menu items (SUPER_ADMIN)")
public class AdminMenuController {

    private final MenuAdminService service;

    public AdminMenuController(MenuAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All menu items ordered by menu then position (inactive included), optionally of one menu")
    public ApiResponse<List<MenuItemDto>> list(@RequestParam(required = false) MenuGroup menu) {
        return ApiResponse.ok(service.list(menu));
    }

    @GetMapping("/{id}")
    @Operation(summary = "One menu item")
    public ApiResponse<MenuItemDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a menu item (appended to the end of its menu unless sortOrder is given)")
    public ApiResponse<MenuItemDto> create(@Valid @RequestBody MenuItemRequest request) {
        return ApiResponse.ok(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a menu item")
    public ApiResponse<MenuItemDto> update(@PathVariable Long id, @Valid @RequestBody MenuItemRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a menu item")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.ok();
    }

    @PutMapping("/reorder")
    @Operation(summary = "Set the order of one menu (ids must be exactly the items of that menu)")
    public ApiResponse<List<MenuItemDto>> reorder(@Valid @RequestBody MenuReorderRequest request) {
        return ApiResponse.ok(service.reorder(request));
    }
}
