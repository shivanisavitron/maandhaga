package com.maandhaga.controller.admin;

import java.util.ArrayList;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.request.ImageAttachRequest;
import com.maandhaga.dto.request.ImageOrderRequest;
import com.maandhaga.dto.request.ImageUpdateRequest;
import com.maandhaga.dto.request.ProductCreateRequest;
import com.maandhaga.dto.request.ProductStatusRequest;
import com.maandhaga.dto.request.ProductUpdateRequest;
import com.maandhaga.dto.request.VariantRequest;
import com.maandhaga.dto.request.VariantUpdateRequest;
import com.maandhaga.dto.response.AdminProductDto;
import com.maandhaga.dto.response.AdminProductListItemDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.DeleteResultDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.service.ProductAdminService;
import com.maandhaga.service.ProductImageService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/products")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - products", description = "Products, variants, stock-on-create and images (ADMIN)")
public class AdminProductController {

    private final ProductAdminService productService;
    private final ProductImageService imageService;

    public AdminProductController(ProductAdminService productService, ProductImageService imageService) {
        this.productService = productService;
        this.imageService = imageService;
    }

    @GetMapping
    @Operation(summary = "List products (search q, status, category; paged)")
    public ApiResponse<PageResponse<AdminProductListItemDto>> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) ProductStatus status,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(productService.list(q, status, categoryId, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Product with all variants (incl. inactive), stock and images")
    public ApiResponse<AdminProductDto> get(@PathVariable Long id) {
        return ApiResponse.ok(productService.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a product with nested variants and initial stock")
    public ApiResponse<AdminProductDto> create(@Valid @RequestBody ProductCreateRequest request) {
        return ApiResponse.ok(productService.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update product fields (variants/images/stock have their own endpoints)")
    public ApiResponse<AdminProductDto> update(@PathVariable Long id, @Valid @RequestBody ProductUpdateRequest request) {
        return ApiResponse.ok(productService.update(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a product, or archive it when it was ever ordered")
    public ApiResponse<DeleteResultDto> delete(@PathVariable Long id) {
        return ApiResponse.ok(productService.delete(id));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Set status DRAFT / ACTIVE / ARCHIVED")
    public ApiResponse<AdminProductDto> status(@PathVariable Long id, @Valid @RequestBody ProductStatusRequest request) {
        return ApiResponse.ok(productService.updateStatus(id, request.status()));
    }

    // ---- variants ----

    @PostMapping("/{id}/variants")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a variant (size + colour) with initial stock")
    public ApiResponse<AdminProductDto> addVariant(@PathVariable Long id, @Valid @RequestBody VariantRequest request) {
        return ApiResponse.ok(productService.addVariant(id, request));
    }

    @PutMapping("/{id}/variants/{variantId}")
    @Operation(summary = "Update a variant (sku, price override, active, low stock threshold)")
    public ApiResponse<AdminProductDto> updateVariant(@PathVariable Long id, @PathVariable Long variantId,
            @Valid @RequestBody VariantUpdateRequest request) {
        return ApiResponse.ok(productService.updateVariant(id, variantId, request));
    }

    @DeleteMapping("/{id}/variants/{variantId}")
    @Operation(summary = "Deactivate a variant (soft delete)")
    public ApiResponse<AdminProductDto> deactivateVariant(@PathVariable Long id, @PathVariable Long variantId) {
        return ApiResponse.ok(productService.deactivateVariant(id, variantId));
    }

    // ---- images ----

    @PostMapping(path = "/{id}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Upload one or more images (multipart field 'files' or 'file')")
    public ApiResponse<AdminProductDto> uploadImages(@PathVariable Long id,
            @RequestParam(name = "files", required = false) List<MultipartFile> files,
            @RequestParam(name = "file", required = false) MultipartFile file,
            @RequestParam(required = false) Long colorId,
            @RequestParam(required = false) String altText,
            @RequestParam(defaultValue = "false") boolean primary) {
        List<MultipartFile> all = new ArrayList<>();
        if (files != null) {
            all.addAll(files);
        }
        if (file != null) {
            all.add(file);
        }
        return ApiResponse.ok(imageService.upload(id, all, colorId, altText, primary));
    }

    @PostMapping("/{id}/images/attach")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Attach an existing media-library asset as a product image")
    public ApiResponse<AdminProductDto> attachImage(@PathVariable Long id, @Valid @RequestBody ImageAttachRequest request) {
        return ApiResponse.ok(imageService.attach(id, request));
    }

    @PutMapping("/{id}/images/order")
    @Operation(summary = "Reorder the gallery (all image ids in the new order)")
    public ApiResponse<AdminProductDto> reorderImages(@PathVariable Long id, @Valid @RequestBody ImageOrderRequest request) {
        return ApiResponse.ok(imageService.reorder(id, request));
    }

    @PatchMapping("/{id}/images/{imageId}")
    @Operation(summary = "Edit an image (alt text, colour, primary flag, sort order)")
    public ApiResponse<AdminProductDto> updateImage(@PathVariable Long id, @PathVariable Long imageId,
            @Valid @RequestBody ImageUpdateRequest request) {
        return ApiResponse.ok(imageService.update(id, imageId, request));
    }

    @DeleteMapping("/{id}/images/{imageId}")
    @Operation(summary = "Delete an image (and its media asset when nothing else uses it)")
    public ApiResponse<AdminProductDto> deleteImage(@PathVariable Long id, @PathVariable Long imageId) {
        return ApiResponse.ok(imageService.delete(id, imageId));
    }
}
