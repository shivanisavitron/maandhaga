package com.maandhaga.controller.admin.cms;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.ThemeRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.ThemeDto;
import com.maandhaga.service.cms.ThemeService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/theme")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS theme", description = "Palette tokens (SUPER_ADMIN)")
public class AdminThemeController {

    private final ThemeService themeService;

    public AdminThemeController(ThemeService themeService) {
        this.themeService = themeService;
    }

    @GetMapping
    @Operation(summary = "The five colour tokens and WCAG contrast ratios of charcoal text on white and beige")
    public ApiResponse<ThemeDto> get() {
        return ApiResponse.ok(themeService.get());
    }

    @PutMapping
    @Operation(summary = "Replace the palette (each token must be #RRGGBB); the response includes the contrast ratios")
    public ApiResponse<ThemeDto> update(@Valid @RequestBody ThemeRequest request) {
        return ApiResponse.ok(themeService.update(request));
    }
}
