package com.maandhaga.service.impl;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.request.ImageAttachRequest;
import com.maandhaga.dto.request.ImageOrderRequest;
import com.maandhaga.dto.request.ImageUpdateRequest;
import com.maandhaga.dto.response.AdminProductDto;
import com.maandhaga.entity.MediaAsset;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.MediaAssetRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.service.MediaService;
import com.maandhaga.service.ProductAdminService;
import com.maandhaga.service.ProductImageService;
import com.maandhaga.storage.ImageStorage;
import com.maandhaga.storage.StoredImage;

@Service
public class ProductImageServiceImpl implements ProductImageService {

    public static final String PRODUCT_FOLDER = "products";
    public static final int MAX_IMAGES_PER_PRODUCT = 20;
    public static final int MAX_FILES_PER_REQUEST = 10;

    private final ProductRepository productRepository;
    private final ProductImageRepository imageRepository;
    private final ProductColorRepository colorRepository;
    private final MediaAssetRepository assetRepository;
    private final MediaService mediaService;
    private final ProductAdminService productAdminService;
    private final ImageStorage imageStorage;

    public ProductImageServiceImpl(ProductRepository productRepository, ProductImageRepository imageRepository,
            ProductColorRepository colorRepository, MediaAssetRepository assetRepository, MediaService mediaService,
            ProductAdminService productAdminService, ImageStorage imageStorage) {
        this.productRepository = productRepository;
        this.imageRepository = imageRepository;
        this.colorRepository = colorRepository;
        this.assetRepository = assetRepository;
        this.mediaService = mediaService;
        this.productAdminService = productAdminService;
        this.imageStorage = imageStorage;
    }

    @Override
    @Transactional
    public AdminProductDto upload(Long productId, List<MultipartFile> files, Long colorId, String altText,
            boolean primary) {
        Product p = product(productId);
        if (files == null || files.stream().allMatch(f -> f == null || f.isEmpty())) {
            throw new BadRequestException("IMAGE_EMPTY", "No image file was provided");
        }
        List<MultipartFile> real = files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (real.size() > MAX_FILES_PER_REQUEST) {
            throw new BadRequestException("TOO_MANY_FILES", "Upload at most " + MAX_FILES_PER_REQUEST + " images at once");
        }
        ProductColor color = colorId == null ? null : color(colorId);
        List<ProductImage> existing = new ArrayList<>(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId));
        if (existing.size() + real.size() > MAX_IMAGES_PER_PRODUCT) {
            throw new BusinessRuleException("TOO_MANY_IMAGES",
                    "A product can have at most " + MAX_IMAGES_PER_PRODUCT + " images");
        }
        List<StoredImage> stored = new ArrayList<>();
        try {
            int nextOrder = existing.stream().mapToInt(ProductImage::getSortOrder).max().orElse(-1) + 1;
            ProductImage firstNew = null;
            for (MultipartFile file : real) {
                StoredImage image = imageStorage.store(file, PRODUCT_FOLDER);
                stored.add(image);
                MediaAsset asset = mediaService.register(image, file.getOriginalFilename(), altText);
                ProductImage pi = newImage(p, color, asset, image.url(), altText, nextOrder++);
                existing.add(imageRepository.save(pi));
                if (firstNew == null) {
                    firstNew = pi;
                }
            }
            choosePrimary(existing, primary ? firstNew : null);
        } catch (RuntimeException e) {
            stored.forEach(s -> imageStorage.delete(s.publicId()));
            throw e;
        }
        return productAdminService.get(productId);
    }

    @Override
    @Transactional
    public AdminProductDto attach(Long productId, ImageAttachRequest r) {
        Product p = product(productId);
        MediaAsset asset = assetRepository.findById(r.mediaAssetId())
                .orElseThrow(() -> new NotFoundException("MEDIA_NOT_FOUND", "Media asset not found"));
        ProductColor color = r.colorId() == null ? null : color(r.colorId());
        List<ProductImage> existing = new ArrayList<>(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId));
        if (existing.size() >= MAX_IMAGES_PER_PRODUCT) {
            throw new BusinessRuleException("TOO_MANY_IMAGES",
                    "A product can have at most " + MAX_IMAGES_PER_PRODUCT + " images");
        }
        int nextOrder = existing.stream().mapToInt(ProductImage::getSortOrder).max().orElse(-1) + 1;
        String alt = r.altText() != null && !r.altText().isBlank() ? r.altText().trim() : asset.getAltText();
        ProductImage pi = imageRepository.save(newImage(p, color, asset, asset.getUrl(), alt, nextOrder));
        existing.add(pi);
        choosePrimary(existing, Boolean.TRUE.equals(r.primary()) ? pi : null);
        return productAdminService.get(productId);
    }

    @Override
    @Transactional
    public AdminProductDto update(Long productId, Long imageId, ImageUpdateRequest r) {
        product(productId);
        List<ProductImage> images = new ArrayList<>(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId));
        ProductImage image = images.stream().filter(i -> i.getId().equals(imageId)).findFirst()
                .orElseThrow(() -> new NotFoundException("IMAGE_NOT_FOUND", "Image not found"));
        if (r.altText() != null) {
            image.setAltText(r.altText().isBlank() ? null : r.altText().trim());
        }
        if (Boolean.TRUE.equals(r.clearColor())) {
            image.setColor(null);
        } else if (r.colorId() != null) {
            image.setColor(color(r.colorId()));
        }
        if (r.sortOrder() != null) {
            image.setSortOrder(r.sortOrder());
        }
        imageRepository.save(image);
        choosePrimary(images, Boolean.TRUE.equals(r.primary()) ? image : null);
        return productAdminService.get(productId);
    }

    @Override
    @Transactional
    public AdminProductDto reorder(Long productId, ImageOrderRequest r) {
        product(productId);
        List<ProductImage> images = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId);
        Map<Long, ProductImage> byId = images.stream().collect(Collectors.toMap(ProductImage::getId, Function.identity()));
        Set<Long> requested = new HashSet<>(r.imageIds());
        if (requested.size() != r.imageIds().size() || !requested.equals(byId.keySet())) {
            throw new BadRequestException("INVALID_ORDER", "imageIds must list every image of the product exactly once");
        }
        int order = 0;
        for (Long id : r.imageIds()) {
            byId.get(id).setSortOrder(order++);
        }
        imageRepository.saveAll(images);
        return productAdminService.get(productId);
    }

    @Override
    @Transactional
    public AdminProductDto delete(Long productId, Long imageId) {
        product(productId);
        List<ProductImage> images = new ArrayList<>(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId));
        ProductImage image = images.stream().filter(i -> i.getId().equals(imageId)).findFirst()
                .orElseThrow(() -> new NotFoundException("IMAGE_NOT_FOUND", "Image not found"));
        Long assetId = image.getMediaAsset() == null ? null : image.getMediaAsset().getId();
        images.remove(image);
        imageRepository.delete(image);
        imageRepository.flush();
        choosePrimary(images, null);
        if (assetId != null) {
            mediaService.purgeIfUnreferenced(assetId);
        }
        return productAdminService.get(productId);
    }

    // ---- helpers ---------------------------------------------------------------------------------------

    /**
     * Keeps exactly one primary image: {@code preferred} when given, else the current primary, else the first
     * image in gallery order.
     */
    private void choosePrimary(List<ProductImage> images, ProductImage preferred) {
        if (images.isEmpty()) {
            return;
        }
        ProductImage chosen = preferred;
        if (chosen == null) {
            chosen = images.stream().filter(ProductImage::isPrimary).findFirst().orElse(null);
        }
        if (chosen == null) {
            chosen = images.stream()
                    .min(Comparator.comparingInt(ProductImage::getSortOrder).thenComparing(ProductImage::getId))
                    .orElseThrow();
        }
        for (ProductImage i : images) {
            boolean shouldBe = i == chosen || (i.getId() != null && i.getId().equals(chosen.getId()));
            if (i.isPrimary() != shouldBe) {
                i.setPrimary(shouldBe);
                imageRepository.save(i);
            }
        }
    }

    private static ProductImage newImage(Product p, ProductColor color, MediaAsset asset, String url, String alt,
            int order) {
        ProductImage pi = new ProductImage();
        pi.setProduct(p);
        pi.setColor(color);
        pi.setMediaAsset(asset);
        pi.setUrl(url);
        pi.setAltText(alt == null || alt.isBlank() ? null : alt.trim());
        pi.setSortOrder(order);
        pi.setPrimary(false);
        return pi;
    }

    private Product product(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
    }

    private ProductColor color(Long id) {
        return colorRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("COLOR_NOT_FOUND", "Colour " + id + " not found"));
    }
}
