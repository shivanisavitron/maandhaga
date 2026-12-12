package com.maandhaga.controller.admin.cms;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.request.cms.SectionRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.SectionDto;
import com.maandhaga.service.cms.SectionAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/sections")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS homepage sections", description = "Edit and reorder the fixed homepage sections (SUPER_ADMIN)")
public class AdminSectionController {

    private final SectionAdminService service;

    public AdminSectionController(SectionAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All homepage sections in display order (hidden ones included)")
    public ApiResponse<List<SectionDto>> list() {
        return ApiResponse.ok(service.list());
    }

    @GetMapping("/{id}")
    @Operation(summary = "One section")
    public ApiResponse<SectionDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Edit title, subtitle, visibility, order and config. Sections cannot be created or "
            + "deleted and sectionKey is immutable")
    public ApiResponse<SectionDto> update(@PathVariable Long id, @Valid @RequestBody SectionRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @PutMapping("/reorder")
    @Operation(summary = "Set the display order (ids must be every section exactly once)")
    public ApiResponse<List<SectionDto>> reorder(@Valid @RequestBody ReorderRequest request) {
        return ApiResponse.ok(service.reorder(request));
    }
}
