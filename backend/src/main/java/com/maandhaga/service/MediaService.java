package com.maandhaga.service;

import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.response.MediaAssetDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.MediaAsset;
import com.maandhaga.storage.StoredImage;

/** Media library on top of ImageStorage and the media_assets table. */
public interface MediaService {

    MediaAssetDto upload(MultipartFile file, String altText);

    PageResponse<MediaAssetDto> list(int page, int size);

    /** Deletes the file and its row; 409 MEDIA_IN_USE while a product image, banner, category etc. references it. */
    void delete(Long id);

    /** Registers an already stored image as a media asset (used by product image upload). */
    MediaAsset register(StoredImage image, String originalFilename, String altText);

    /** True when any product image, category, banner, collection, testimonial or setting still uses the asset. */
    boolean isReferenced(MediaAsset asset);

    /** Removes the asset row and its stored file; the caller has made sure nothing references it. */
    void purge(MediaAsset asset);

    /** Purges the asset (row and file) when it exists and nothing references it any more; otherwise does nothing. */
    void purgeIfUnreferenced(Long assetId);
}
