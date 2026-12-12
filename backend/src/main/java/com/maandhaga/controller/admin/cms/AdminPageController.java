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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.CmsPageRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.PageDto;
import com.maandhaga.service.cms.PageAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/pages")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS pages", description = "Policy and content pages (SUPER_ADMIN)")
public class AdminPageController {

    private final PageAdminService service;

    public AdminPageController(PageAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All pages (drafts included)")
    public ApiResponse<List<PageDto>> list() {
        return ApiResponse.ok(service.list());
    }

    @GetMapping("/{id}")
    @Operation(summary = "One page with its sanitised HTML body")
    public ApiResponse<PageDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a page; bodyHtml is sanitised with an allow-list (409 SLUG_TAKEN on a duplicate slug)")
    public ApiResponse<PageDto> create(@Valid @RequestBody CmsPageRequest request) {
        return ApiResponse.ok(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a page; bodyHtml is sanitised again")
    public ApiResponse<PageDto> update(@PathVariable Long id, @Valid @RequestBody CmsPageRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a page")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.ok();
    }
}
