package com.maandhaga.mapper;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.maandhaga.dto.response.AdminProductDto;
import com.maandhaga.dto.response.AdminProductListItemDto;
import com.maandhaga.dto.response.CategoryDto;
import com.maandhaga.dto.response.ColorDto;
import com.maandhaga.dto.response.ColorSwatchDto;
import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.dto.response.InventoryMovementDto;
import com.maandhaga.dto.response.MediaAssetDto;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductDetailDto;
import com.maandhaga.dto.response.ReviewDto;
import com.maandhaga.dto.response.SizeDto;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.InventoryMovement;
import com.maandhaga.entity.MediaAsset;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.Review;
import com.maandhaga.util.MoneyUtil;

/**
 * Pure entity to DTO mapping for the catalog. Callers batch-load associations first (open-in-view is off), so no
 * method here triggers lazy loading beyond reading ids of already known associations.
 */
@Component
public class CatalogMapper {

    /** Gallery order: primary image first, then sort order, then id. */
    public static List<ProductImage> orderImages(Collection<ProductImage> images) {
        List<ProductImage> list = new ArrayList<>(images);
        list.sort(Comparator.comparing((ProductImage i) -> !i.isPrimary())
                .thenComparingInt(ProductImage::getSortOrder)
                .thenComparing(ProductImage::getId));
        return list;
    }

    public static boolean inStock(Collection<ProductVariant> variants, Map<Long, Integer> available) {
        return variants.stream().anyMatch(v -> v.isActive() && available.getOrDefault(v.getId(), 0) > 0);
    }

    public CategoryDto toCategory(Category c, long productCount, List<CategoryDto> children) {
        Long parentId = c.getParent() == null ? null : c.getParent().getId();
        return new CategoryDto(c.getId(), c.getName(), c.getSlug(), parentId, c.getImageUrl(), c.getDescription(),
                c.getSortOrder(), c.isActive(), c.isShowOnHome(), productCount, children);
    }

    public SizeDto toSize(ProductSize s) {
        return new SizeDto(s.getId(), s.getLabel(), s.getSortOrder());
    }

    public ColorDto toColor(ProductColor c) {
        return new ColorDto(c.getId(), c.getName(), c.getHexCode());
    }

    /**
     * @param images   all images of the product (any order)
     * @param variants variants of the product (inactive ones are ignored)
     * @param available available quantity per variant id
     */
    public ProductCardDto toCard(Product p, String categoryName, String categorySlug, Collection<ProductImage> images,
            Collection<ProductVariant> variants, Map<Long, Integer> available) {
        List<ProductImage> ordered = orderImages(images);
        String main = ordered.isEmpty() ? null : ordered.get(0).getUrl();
        String hover = ordered.size() > 1 ? ordered.get(1).getUrl() : null;
        Map<Long, ColorSwatchDto> colors = new LinkedHashMap<>();
        List<ProductVariant> active = variants.stream().filter(ProductVariant::isActive).toList();
        for (ProductVariant v : active) {
            ProductColor c = v.getColor();
            colors.putIfAbsent(c.getId(), new ColorSwatchDto(c.getId(), c.getName(), c.getHexCode()));
        }
        return new ProductCardDto(p.getId(), p.getSlug(), p.getName(), categoryName, categorySlug,
                MoneyUtil.of(p.getSalePrice()), MoneyUtil.of(p.getMrp()), MoneyUtil.of(p.getDiscountPct()),
                main, hover, List.copyOf(colors.values()), inStock(active, available), p.isFeatured(),
                p.isNewArrival(), p.isFestive(), p.getAvgRating(), p.getReviewCount());
    }

    /**
     * @param availableCap upper bound for the exposed availableQty (setting checkout.maxQtyPerItem)
     * @param inventories  inventory rows of the product's variants keyed by variant id
     * @param defaultLowStock the global low stock threshold
     */
    public ProductDetailDto toDetail(Product p, Category category, Collection<ProductImage> images,
            Collection<ProductVariant> variants, Map<Long, Inventory> inventories, int availableCap,
            int defaultLowStock) {
        List<ProductDetailDto.Image> imageDtos = orderImages(images).stream()
                .map(i -> new ProductDetailDto.Image(i.getId(), i.getUrl(), i.getAltText(),
                        i.getColor() == null ? null : i.getColor().getId(), i.isPrimary(), i.getSortOrder()))
                .toList();
        List<ProductVariant> active = variants.stream()
                .filter(ProductVariant::isActive)
                .sorted(Comparator.comparingInt((ProductVariant v) -> v.getSize().getSortOrder())
                        .thenComparing(v -> v.getColor().getName())
                        .thenComparing(ProductVariant::getId))
                .toList();
        List<ProductDetailDto.Variant> variantDtos = new ArrayList<>();
        Map<Long, ProductDetailDto.SizeOption> sizes = new LinkedHashMap<>();
        Map<Long, ProductDetailDto.ColorOption> colors = new LinkedHashMap<>();
        boolean anyStock = false;
        for (ProductVariant v : active) {
            Inventory inv = inventories.get(v.getId());
            int avail = inv == null ? 0 : Math.max(0, inv.available());
            boolean inStock = avail > 0;
            anyStock |= inStock;
            int threshold = inv != null && inv.getLowStockThreshold() != null ? inv.getLowStockThreshold()
                    : defaultLowStock;
            BigDecimal price = MoneyUtil.of(v.getPriceOverride() != null ? v.getPriceOverride() : p.getSalePrice());
            variantDtos.add(new ProductDetailDto.Variant(v.getId(), v.getSku(), v.getSize().getId(),
                    v.getSize().getLabel(), v.getColor().getId(), v.getColor().getName(), v.getColor().getHexCode(),
                    price, MoneyUtil.of(p.getMrp()), MoneyUtil.discountPercent(p.getMrp(), price), inStock,
                    Math.min(avail, Math.max(availableCap, 0)), inStock && avail <= threshold));
            ProductSize s = v.getSize();
            sizes.merge(s.getId(), new ProductDetailDto.SizeOption(s.getId(), s.getLabel(), inStock),
                    (a, b) -> new ProductDetailDto.SizeOption(a.id(), a.label(), a.inStock() || b.inStock()));
            ProductColor c = v.getColor();
            colors.merge(c.getId(), new ProductDetailDto.ColorOption(c.getId(), c.getName(), c.getHexCode(), inStock),
                    (a, b) -> new ProductDetailDto.ColorOption(a.id(), a.name(), a.hexCode(),
                            a.inStock() || b.inStock()));
        }
        return new ProductDetailDto(p.getId(), p.getSlug(), p.getName(), p.getSkuBase(), p.getDescription(),
                p.getFabric(), p.getCareInstructions(),
                new ProductDetailDto.CategoryRef(category.getId(), category.getName(), category.getSlug()),
                MoneyUtil.of(p.getSalePrice()), MoneyUtil.of(p.getMrp()), MoneyUtil.of(p.getDiscountPct()), anyStock,
                p.isFeatured(), p.isNewArrival(), p.isFestive(), p.getAvgRating(), p.getReviewCount(), imageDtos,
                List.copyOf(sizes.values()), List.copyOf(colors.values()), List.copyOf(variantDtos));
    }

    public AdminProductDto toAdminProduct(Product p, Category category, Collection<ProductImage> images,
            Collection<ProductVariant> variants, Map<Long, Inventory> inventories) {
        List<AdminProductDto.Image> imageDtos = orderImages(images).stream()
                .map(i -> new AdminProductDto.Image(i.getId(), i.getUrl(), i.getAltText(),
                        i.getColor() == null ? null : i.getColor().getId(),
                        i.getMediaAsset() == null ? null : i.getMediaAsset().getId(), i.getSortOrder(),
                        i.isPrimary()))
                .toList();
        List<AdminProductDto.Variant> variantDtos = variants.stream()
                .sorted(Comparator.comparing(ProductVariant::getId))
                .map(v -> toAdminVariant(v, inventories.get(v.getId())))
                .toList();
        return new AdminProductDto(p.getId(), p.getName(), p.getSlug(), p.getSkuBase(), p.getDescription(),
                p.getFabric(), p.getCareInstructions(), category.getId(), category.getName(),
                MoneyUtil.of(p.getMrp()), MoneyUtil.of(p.getSalePrice()), MoneyUtil.of(p.getDiscountPct()),
                p.getStatus().name(), p.isFeatured(), p.isFestive(), p.isNewArrival(), p.getSoldCount(),
                p.getAvgRating(), p.getReviewCount(), p.getVersion(), p.getCreatedAt(), p.getUpdatedAt(), imageDtos,
                variantDtos);
    }

    public AdminProductDto.Variant toAdminVariant(ProductVariant v, Inventory inv) {
        int onHand = inv == null ? 0 : inv.getOnHand();
        int reserved = inv == null ? 0 : inv.getReserved();
        return new AdminProductDto.Variant(v.getId(), v.getSku(), v.getSize().getId(), v.getSize().getLabel(),
                v.getColor().getId(), v.getColor().getName(), v.getColor().getHexCode(),
                v.getPriceOverride() == null ? null : MoneyUtil.of(v.getPriceOverride()), v.isActive(), onHand,
                reserved, onHand - reserved, inv == null ? null : inv.getLowStockThreshold());
    }

    public AdminProductListItemDto toAdminListItem(Product p, Category category, String imageUrl, int variantCount,
            int totalAvailable) {
        return new AdminProductListItemDto(p.getId(), p.getName(), p.getSlug(), p.getSkuBase(), category.getId(),
                category.getName(), MoneyUtil.of(p.getMrp()), MoneyUtil.of(p.getSalePrice()),
                MoneyUtil.of(p.getDiscountPct()), p.getStatus().name(), imageUrl, variantCount, totalAvailable,
                p.getSoldCount(), p.isFeatured(), p.isFestive(), p.isNewArrival(), p.getUpdatedAt());
    }

    /** Inventory row with variant, product, size and colour loaded. */
    public InventoryDto toInventory(Inventory inv, int defaultThreshold) {
        ProductVariant v = inv.getVariant();
        int effective = inv.getLowStockThreshold() != null ? inv.getLowStockThreshold() : defaultThreshold;
        int available = inv.available();
        return new InventoryDto(v.getId(), v.getProduct().getId(), v.getProduct().getName(), v.getSku(),
                v.getSize().getLabel(), v.getColor().getName(), inv.getOnHand(), inv.getReserved(), available,
                inv.getLowStockThreshold(), effective, available <= effective, v.isActive(), inv.getUpdatedAt());
    }

    public InventoryMovementDto toMovement(InventoryMovement m) {
        return new InventoryMovementDto(m.getId(), m.getVariant().getId(), m.getType().name(), m.getQuantity(),
                m.getReference(), m.getNote(), m.getActorUserId(), m.getCreatedAt());
    }

    public MediaAssetDto toMedia(MediaAsset a) {
        return new MediaAssetDto(a.getId(), a.getUrl(), a.getStorage().name(), a.getOriginalFilename(),
                a.getContentType(), a.getSizeBytes(), a.getWidth(), a.getHeight(), a.getAltText(), a.getCreatedAt());
    }

    /** Review with the reviewer loaded; shows "Priya S." style names only. */
    public ReviewDto toReview(Review r) {
        return new ReviewDto(r.getId(), r.getRating(), r.getTitle(), r.getBody(), displayName(r.getUser().getName()),
                r.getOrderItem() != null, r.getStatus().name(), r.getCreatedAt());
    }

    public static String displayName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return "Customer";
        }
        String[] parts = fullName.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0];
        }
        String last = parts[parts.length - 1];
        return parts[0] + " " + last.substring(0, 1).toUpperCase() + ".";
    }
}
