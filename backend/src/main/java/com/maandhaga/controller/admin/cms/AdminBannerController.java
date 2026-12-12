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

import com.maandhaga.dto.request.cms.BannerReorderRequest;
import com.maandhaga.dto.request.cms.BannerRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.BannerDto;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.service.cms.BannerAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/banners")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS banners", description = "Hero, festive and promo banners (SUPER_ADMIN)")
public class AdminBannerController {

    private final BannerAdminService service;

    public AdminBannerController(BannerAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All banners (inactive and scheduled included), optionally of one placement")
    public ApiResponse<List<BannerDto>> list(@RequestParam(required = false) BannerPlacement placement) {
        return ApiResponse.ok(service.list(placement));
    }

    @GetMapping("/{id}")
    @Operation(summary = "One banner")
    public ApiResponse<BannerDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a banner (appended to the end of its placement unless sortOrder is given)")
    public ApiResponse<BannerDto> create(@Valid @RequestBody BannerRequest request) {
        return ApiResponse.ok(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a banner")
    public ApiResponse<BannerDto> update(@PathVariable Long id, @Valid @RequestBody BannerRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a banner")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.ok();
    }

    @PutMapping("/reorder")
    @Operation(summary = "Set the order of one placement (ids must be exactly the banners of that placement)")
    public ApiResponse<List<BannerDto>> reorder(@Valid @RequestBody BannerReorderRequest request) {
        return ApiResponse.ok(service.reorder(request));
    }
}
