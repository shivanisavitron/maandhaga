package com.maandhaga.controller;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ReviewRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReviewDto;
import com.maandhaga.service.ReviewService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/products")
@Tag(name = "Catalog - reviews", description = "Product reviews")
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @GetMapping("/{slug}/reviews")
    @Operation(summary = "Approved reviews of a product (public, newest first, paged)")
    public ApiResponse<PageResponse<ReviewDto>> list(@PathVariable String slug,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.ok(reviewService.listApproved(slug, page, size));
    }

    @PostMapping("/{id}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Review a product (authenticated, verified purchasers only, one per product; starts PENDING)")
    public ApiResponse<ReviewDto> create(@PathVariable Long id, @Valid @RequestBody ReviewRequest request) {
        return ApiResponse.ok(reviewService.submit(id, request));
    }
}
