package com.maandhaga.service.impl;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.response.MediaAssetDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.MediaAsset;
import com.maandhaga.entity.enums.MediaStorage;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.MediaAssetRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.MediaService;
import com.maandhaga.storage.ImageStorage;
import com.maandhaga.storage.LocalImageStorage;
import com.maandhaga.storage.StoredImage;

@Service
public class MediaServiceImpl implements MediaService {

    /** Folder (under the upload directory) for the media library. */
    public static final String LIBRARY_FOLDER = "library";
    private static final int MAX_PAGE_SIZE = 100;

    private final MediaAssetRepository assetRepository;
    private final CatalogLookupRepository lookupRepository;
    private final UserRepository userRepository;
    private final ImageStorage imageStorage;
    private final CatalogMapper mapper;

    public MediaServiceImpl(MediaAssetRepository assetRepository, CatalogLookupRepository lookupRepository,
            UserRepository userRepository, ImageStorage imageStorage, CatalogMapper mapper) {
        this.assetRepository = assetRepository;
        this.lookupRepository = lookupRepository;
        this.userRepository = userRepository;
        this.imageStorage = imageStorage;
        this.mapper = mapper;
    }

    @Override
    @Transactional
    public MediaAssetDto upload(MultipartFile file, String altText) {
        StoredImage stored = imageStorage.store(file, LIBRARY_FOLDER);
        try {
            return mapper.toMedia(register(stored, file.getOriginalFilename(), altText));
        } catch (RuntimeException e) {
            imageStorage.delete(stored.publicId()); // do not leave an orphan file behind a failed insert
            throw e;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<MediaAssetDto> list(int page, int size) {
        int pageSize = size <= 0 ? 24 : Math.min(size, MAX_PAGE_SIZE);
        return PageResponse.of(assetRepository.findAllByOrderByCreatedAtDescIdDesc(
                PageRequest.of(Math.max(0, page), pageSize)), mapper::toMedia);
    }

    @Override
    @Transactional
    public void delete(Long id) {
        MediaAsset asset = assetRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("MEDIA_NOT_FOUND", "Media asset not found"));
        if (isReferenced(asset)) {
            throw new ConflictException("MEDIA_IN_USE", "This file is still used by the catalog or the site content");
        }
        purge(asset);
    }

    @Override
    @Transactional
    public MediaAsset register(StoredImage image, String originalFilename, String altText) {
        MediaAsset asset = new MediaAsset();
        asset.setStorage(image.url().startsWith(LocalImageStorage.URL_PREFIX) ? MediaStorage.LOCAL
                : MediaStorage.CLOUDINARY);
        asset.setPublicId(image.publicId());
        asset.setUrl(image.url());
        asset.setOriginalFilename(originalFilename == null ? null : truncate(originalFilename, 255));
        asset.setContentType(image.contentType());
        asset.setSizeBytes(image.size());
        asset.setWidth(image.width());
        asset.setHeight(image.height());
        asset.setAltText(altText == null || altText.isBlank() ? null : truncate(altText.trim(), 255));
        Long userId = CurrentUser.id();
        if (userId != null) {
            asset.setUploadedBy(userRepository.getReferenceById(userId));
        }
        return assetRepository.save(asset);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isReferenced(MediaAsset asset) {
        String url = asset.getUrl();
        return lookupRepository.countProductImagesUsing(asset.getId(), url) > 0
                || lookupRepository.countCategoriesUsing(url) > 0
                || lookupRepository.countBannersUsing(url) > 0
                || lookupRepository.countCollectionsUsing(url) > 0
                || lookupRepository.countTestimonialsUsing(url) > 0
                || lookupRepository.countSettingsUsing(url) > 0;
    }

    @Override
    @Transactional
    public void purge(MediaAsset asset) {
        String publicId = asset.getPublicId();
        assetRepository.delete(asset);
        assetRepository.flush();
        if (publicId != null) {
            imageStorage.delete(publicId);
        }
    }

    @Override
    @Transactional
    public void purgeIfUnreferenced(Long assetId) {
        assetRepository.findById(assetId).filter(a -> !isReferenced(a)).ifPresent(this::purge);
    }

    private static String truncate(String s, int max) {
        return s.length() > max ? s.substring(0, max) : s;
    }
}
