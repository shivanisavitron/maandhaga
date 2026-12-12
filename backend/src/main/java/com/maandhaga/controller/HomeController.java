package com.maandhaga.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.HomeDto;
import com.maandhaga.service.HomeService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/home")
@Tag(name = "Home", description = "Storefront home page aggregate")
public class HomeController {

    private final HomeService homeService;

    public HomeController(HomeService homeService) {
        this.homeService = homeService;
    }

    @GetMapping
    @Operation(summary = "Home page: live banners and the visible sections in configured order, each with its data")
    public ApiResponse<HomeDto> home() {
        return ApiResponse.ok(homeService.home());
    }
}
