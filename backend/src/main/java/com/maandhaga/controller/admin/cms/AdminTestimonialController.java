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

import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.request.cms.TestimonialRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.TestimonialDto;
import com.maandhaga.service.cms.TestimonialAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/testimonials")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS testimonials", description = "Customer testimonials (SUPER_ADMIN)")
public class AdminTestimonialController {

    private final TestimonialAdminService service;

    public AdminTestimonialController(TestimonialAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All testimonials in display order (inactive included)")
    public ApiResponse<List<TestimonialDto>> list() {
        return ApiResponse.ok(service.list());
    }

    @GetMapping("/{id}")
    @Operation(summary = "One testimonial")
    public ApiResponse<TestimonialDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a testimonial (appended at the end unless sortOrder is given)")
    public ApiResponse<TestimonialDto> create(@Valid @RequestBody TestimonialRequest request) {
        return ApiResponse.ok(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a testimonial")
    public ApiResponse<TestimonialDto> update(@PathVariable Long id, @Valid @RequestBody TestimonialRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a testimonial")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.ok();
    }

    @PutMapping("/reorder")
    @Operation(summary = "Set the display order (ids must be every testimonial exactly once)")
    public ApiResponse<List<TestimonialDto>> reorder(@Valid @RequestBody ReorderRequest request) {
        return ApiResponse.ok(service.reorder(request));
    }
}
