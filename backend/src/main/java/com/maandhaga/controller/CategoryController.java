package com.maandhaga.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.CategoryDto;
import com.maandhaga.service.CategoryService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/categories")
@Tag(name = "Catalog - categories", description = "Public category tree")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    @Operation(summary = "Category tree (active categories only) with product counts")
    public ApiResponse<List<CategoryDto>> tree() {
        return ApiResponse.ok(categoryService.tree());
    }
}
