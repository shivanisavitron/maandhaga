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

import com.maandhaga.dto.request.cms.CollectionProductsRequest;
import com.maandhaga.dto.request.cms.CollectionRequest;
import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.CmsAdminDtos.CollectionDto;
import com.maandhaga.dto.response.cms.CmsAdminDtos.CollectionProductDto;
import com.maandhaga.service.cms.CollectionAdminService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/cms/collections")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Tag(name = "Admin - CMS collections", description = "Curated collections and their products (SUPER_ADMIN)")
public class AdminCollectionController {

    private final CollectionAdminService service;

    public AdminCollectionController(CollectionAdminService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "All collections with product counts")
    public ApiResponse<List<CollectionDto>> list() {
        return ApiResponse.ok(service.list());
    }

    @GetMapping("/{id}")
    @Operation(summary = "One collection")
    public ApiResponse<CollectionDto> get(@PathVariable Long id) {
        return ApiResponse.ok(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a collection (slug generated from the name when blank; 409 SLUG_TAKEN on a duplicate)")
    public ApiResponse<CollectionDto> create(@Valid @RequestBody CollectionRequest request) {
        return ApiResponse.ok(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a collection")
    public ApiResponse<CollectionDto> update(@PathVariable Long id, @Valid @RequestBody CollectionRequest request) {
        return ApiResponse.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a collection and its product memberships")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.ok();
    }

    @PutMapping("/reorder")
    @Operation(summary = "Set the display order (ids must be every collection exactly once)")
    public ApiResponse<List<CollectionDto>> reorder(@Valid @RequestBody ReorderRequest request) {
        return ApiResponse.ok(service.reorder(request));
    }

    @GetMapping("/{id}/products")
    @Operation(summary = "Products of the collection in display order")
    public ApiResponse<List<CollectionProductDto>> products(@PathVariable Long id) {
        return ApiResponse.ok(service.products(id));
    }

    @PutMapping("/{id}/products")
    @Operation(summary = "Replace the membership with exactly these product ids in this order (404 for unknown products)")
    public ApiResponse<List<CollectionProductDto>> setProducts(@PathVariable Long id,
            @Valid @RequestBody CollectionProductsRequest request) {
        return ApiResponse.ok(service.setProducts(id, request));
    }
}
