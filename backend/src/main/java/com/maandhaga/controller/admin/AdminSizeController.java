package com.maandhaga.controller.admin;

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

import com.maandhaga.dto.request.SizeRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.SizeDto;
import com.maandhaga.service.ProductAttributeService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/sizes")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - sizes", description = "Size catalog (ADMIN)")
public class AdminSizeController {

    private final ProductAttributeService attributeService;

    public AdminSizeController(ProductAttributeService attributeService) {
        this.attributeService = attributeService;
    }

    @GetMapping
    @Operation(summary = "All sizes in display order")
    public ApiResponse<List<SizeDto>> list() {
        return ApiResponse.ok(attributeService.listSizes());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a size")
    public ApiResponse<SizeDto> create(@Valid @RequestBody SizeRequest request) {
        return ApiResponse.ok(attributeService.createSize(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a size")
    public ApiResponse<SizeDto> update(@PathVariable Long id, @Valid @RequestBody SizeRequest request) {
        return ApiResponse.ok(attributeService.updateSize(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a size (409 SIZE_IN_USE when a variant uses it)")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        attributeService.deleteSize(id);
        return ApiResponse.ok();
    }
}
