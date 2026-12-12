package com.maandhaga.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.PublicPageDto;
import com.maandhaga.service.cms.PageAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/pages")
@Tag(name = "Pages", description = "Public CMS pages (policies, about, contact)")
public class PageController {

    private final PageAdminService pageService;

    public PageController(PageAdminService pageService) {
        this.pageService = pageService;
    }

    @GetMapping("/{slug}")
    @Operation(summary = "A published page by slug (404 when missing or unpublished)")
    public ApiResponse<PublicPageDto> get(@PathVariable String slug) {
        return ApiResponse.ok(pageService.published(slug));
    }
}
