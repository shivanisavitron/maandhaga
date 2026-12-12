package com.maandhaga.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.SiteConfigDto;
import com.maandhaga.service.cms.SiteConfigService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/site")
@Tag(name = "Site", description = "Public site configuration managed by the SUPER_ADMIN")
public class SiteController {

    private final SiteConfigService siteConfigService;

    public SiteController(SiteConfigService siteConfigService) {
        this.siteConfigService = siteConfigService;
    }

    @GetMapping("/config")
    @Operation(summary = "Brand, theme, announcement bar, menus, contact, social, SEO defaults, newsletter copy and "
            + "public business flags (cached about 60 s, evicted on every CMS/settings write)")
    public ApiResponse<SiteConfigDto> config() {
        return ApiResponse.ok(siteConfigService.get());
    }
}
