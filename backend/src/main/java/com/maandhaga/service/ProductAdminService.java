package com.maandhaga.service;

import com.maandhaga.dto.request.ProductCreateRequest;
import com.maandhaga.dto.request.ProductUpdateRequest;
import com.maandhaga.dto.request.VariantRequest;
import com.maandhaga.dto.request.VariantUpdateRequest;
import com.maandhaga.dto.response.AdminProductDto;
import com.maandhaga.dto.response.AdminProductListItemDto;
import com.maandhaga.dto.response.DeleteResultDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.ProductStatus;

/** Admin product management (products, variants, status). Images live in {@link ProductImageService}. */
public interface ProductAdminService {

    /** q matches name, slug, sku base or any variant SKU (case-insensitive contains). */
    PageResponse<AdminProductListItemDto> list(String q, ProductStatus status, Long categoryId, int page, int size);

    AdminProductDto get(Long id);

    AdminProductDto create(ProductCreateRequest request);

    AdminProductDto update(Long id, ProductUpdateRequest request);

    /** Hard delete, or archive instead when the product was ever ordered. */
    DeleteResultDto delete(Long id);

    /** ACTIVE requires at least one active variant (422 PRODUCT_NEEDS_VARIANT). */
    AdminProductDto updateStatus(Long id, ProductStatus status);

    AdminProductDto addVariant(Long productId, VariantRequest request);

    AdminProductDto updateVariant(Long productId, Long variantId, VariantUpdateRequest request);

    /** Soft delete: the variant stays (orders reference it) but is hidden and cannot be bought. */
    AdminProductDto deactivateVariant(Long productId, Long variantId);
}
