package com.maandhaga.controller.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.SettingsUpdateRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.SettingsViewDto;
import com.maandhaga.service.cms.SettingsAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/settings")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - settings", description = "Business settings editor (SUPER_ADMIN)")
public class AdminSettingsController {

    private final SettingsAdminService settingsService;

    public AdminSettingsController(SettingsAdminService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    @Operation(summary = "All settings grouped, with type, bounds, default and whether the value is public")
    public ApiResponse<SettingsViewDto> get() {
        return ApiResponse.ok(settingsService.view());
    }

    @PutMapping
    @Operation(summary = "Batch update: every value is validated per key (unknown keys rejected); "
            + "nothing is saved unless all are valid")
    public ApiResponse<SettingsViewDto> update(@Valid @RequestBody SettingsUpdateRequest request) {
        return ApiResponse.ok(settingsService.update(request.values()));
    }
}
