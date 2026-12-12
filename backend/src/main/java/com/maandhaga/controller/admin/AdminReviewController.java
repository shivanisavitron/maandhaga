package com.maandhaga.controller.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.adminops.ReviewModerationRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminReviewDto;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.service.adminops.AdminReviewService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/reviews")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - reviews", description = "Review moderation (ADMIN)")
public class AdminReviewController {

    private final AdminReviewService reviews;

    public AdminReviewController(AdminReviewService reviews) {
        this.reviews = reviews;
    }

    @GetMapping
    @Operation(summary = "List reviews with product and reviewer (optional status PENDING|APPROVED|REJECTED, paged, newest first)")
    public ApiResponse<PageResponse<AdminReviewDto>> list(@RequestParam(required = false) ReviewStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(reviews.list(status, page, size));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Approve or reject a review; the product's avgRating/reviewCount are recomputed (400 INVALID_REVIEW_STATUS, 404 REVIEW_NOT_FOUND)")
    public ApiResponse<AdminReviewDto> moderate(@PathVariable long id,
            @Valid @RequestBody ReviewModerationRequest request) {
        return ApiResponse.ok(reviews.moderate(id, request.status()));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a review and recompute the product rating")
    public ApiResponse<Void> delete(@PathVariable long id) {
        reviews.delete(id);
        return ApiResponse.ok();
    }
}
