package com.maandhaga.service;

import java.util.List;

import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.request.ImageAttachRequest;
import com.maandhaga.dto.request.ImageOrderRequest;
import com.maandhaga.dto.request.ImageUpdateRequest;
import com.maandhaga.dto.response.AdminProductDto;

/**
 * Admin management of product images. Every method returns the refreshed admin product. A product always has
 * exactly one primary image once it has any image; the gallery is ordered primary first, then by sort order.
 */
public interface ProductImageService {

    /** Stores the files through ImageStorage, registers them in media_assets and attaches them to the product. */
    AdminProductDto upload(Long productId, List<MultipartFile> files, Long colorId, String altText, boolean primary);

    /** Attaches an asset that is already in the media library. */
    AdminProductDto attach(Long productId, ImageAttachRequest request);

    AdminProductDto update(Long productId, Long imageId, ImageUpdateRequest request);

    AdminProductDto reorder(Long productId, ImageOrderRequest request);

    /** Removes the image; its media asset and file are deleted too when nothing else references them. */
    AdminProductDto delete(Long productId, Long imageId);
}
