package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ProductCreateRequest;
import com.maandhaga.dto.request.ProductUpdateRequest;
import com.maandhaga.dto.request.VariantRequest;
import com.maandhaga.dto.request.VariantUpdateRequest;
import com.maandhaga.dto.response.AdminProductDto;
import com.maandhaga.dto.response.AdminProductListItemDto;
import com.maandhaga.dto.response.DeleteResultDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductColorRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductSizeRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.MediaService;
import com.maandhaga.service.ProductAdminService;
import com.maandhaga.service.spec.ProductSpecifications;
import com.maandhaga.util.MoneyUtil;
import com.maandhaga.util.SkuGenerator;
import com.maandhaga.util.SlugUtil;

@Service
public class ProductAdminServiceImpl implements ProductAdminService {

    /** Slugs that would be shadowed by fixed routes under /products. */
    private static final Set<String> RESERVED_SLUGS = Set.of("suggest", "filters");
    private static final Pattern SKU_BASE = Pattern.compile("^[A-Z0-9][A-Z0-9-]{2,39}$");
    private static final int MAX_PAGE_SIZE = 100;

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductImageRepository imageRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductSizeRepository sizeRepository;
    private final ProductColorRepository colorRepository;
    private final InventoryRepository inventoryRepository;
    private final CatalogLookupRepository lookupRepository;
    private final InventoryService inventoryService;
    private final MediaService mediaService;
    private final CatalogMapper mapper;

    public ProductAdminServiceImpl(ProductRepository productRepository, CategoryRepository categoryRepository,
            ProductImageRepository imageRepository, ProductVariantRepository variantRepository,
            ProductSizeRepository sizeRepository, ProductColorRepository colorRepository,
            InventoryRepository inventoryRepository, CatalogLookupRepository lookupRepository,
            InventoryService inventoryService, MediaService mediaService, CatalogMapper mapper) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.imageRepository = imageRepository;
        this.variantRepository = variantRepository;
        this.sizeRepository = sizeRepository;
        this.colorRepository = colorRepository;
        this.inventoryRepository = inventoryRepository;
        this.lookupRepository = lookupRepository;
        this.inventoryService = inventoryService;
        this.mediaService = mediaService;
        this.mapper = mapper;
    }

    // ---- reads -----------------------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminProductListItemDto> list(String q, ProductStatus status, Long categoryId, int page,
            int size) {
        Specification<Product> spec = (root, query, cb) -> cb.conjunction();
        if (q != null && !q.isBlank()) {
            spec = spec.and(ProductSpecifications.adminTextSearch(ProductSpecifications.likePattern(q)));
        }
        if (status != null) {
            spec = spec.and(ProductSpecifications.hasStatus(status));
        }
        if (categoryId != null) {
            spec = spec.and(ProductSpecifications.categoryIn(Set.of(categoryId)));
        }
        int pageSize = size <= 0 ? 20 : Math.min(size, MAX_PAGE_SIZE);
        Page<Product> result = productRepository.findAll(spec, PageRequest.of(Math.max(0, page), pageSize,
                Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"))));
        List<Product> products = result.getContent();
        if (products.isEmpty()) {
            return PageResponse.of(List.of(), result.getNumber(), result.getSize(), result.getTotalElements());
        }
        List<Long> ids = products.stream().map(Product::getId).toList();
        Map<Long, List<ProductImage>> images = imageRepository.findByProductIds(ids).stream()
                .collect(Collectors.groupingBy(i -> i.getProduct().getId()));
        List<ProductVariant> variants = variantRepository.findByProductIdIn(ids);
        Map<Long, List<ProductVariant>> variantsByProduct = variants.stream()
                .collect(Collectors.groupingBy(v -> v.getProduct().getId()));
        Map<Long, Integer> available = new HashMap<>();
        if (!variants.isEmpty()) {
            for (Inventory inv : inventoryRepository
                    .findByVariantIdIn(variants.stream().map(ProductVariant::getId).toList())) {
                available.put(inv.getVariant().getId(), Math.max(0, inv.available()));
            }
        }
        Map<Long, Category> categories = categoryRepository
                .findAllById(products.stream().map(p -> p.getCategory().getId()).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Category::getId, c -> c));
        List<AdminProductListItemDto> items = new ArrayList<>(products.size());
        for (Product p : products) {
            List<ProductVariant> pv = variantsByProduct.getOrDefault(p.getId(), List.of());
            int stock = pv.stream().filter(ProductVariant::isActive)
                    .mapToInt(v -> available.getOrDefault(v.getId(), 0)).sum();
            List<ProductImage> ordered = CatalogMapper.orderImages(images.getOrDefault(p.getId(), List.of()));
            items.add(mapper.toAdminListItem(p, categories.get(p.getCategory().getId()),
                    ordered.isEmpty() ? null : ordered.get(0).getUrl(), pv.size(), stock));
        }
        return PageResponse.of(items, result.getNumber(), result.getSize(), result.getTotalElements());
    }

    @Override
    @Transactional(readOnly = true)
    public AdminProductDto get(Long id) {
        return load(find(id));
    }

    private AdminProductDto load(Product p) {
        List<ProductVariant> variants = variantRepository.findByProductIdOrderByIdAsc(p.getId());
        Map<Long, Inventory> inventories = new HashMap<>();
        for (Inventory inv : inventoryRepository.findByVariantProductIdOrderByVariantIdAsc(p.getId())) {
            inventories.put(inv.getVariant().getId(), inv);
        }
        return mapper.toAdminProduct(p, p.getCategory(), imageRepository.findByProductIdOrderBySortOrderAscIdAsc(p.getId()),
                variants, inventories);
    }

    // ---- create / update / status / delete -------------------------------------------------------------

    @Override
    @Transactional
    public AdminProductDto create(ProductCreateRequest r) {
        Category category = category(r.categoryId());
        validatePrices(r.mrp(), r.salePrice());
        List<VariantRequest> variantRequests = r.variants() == null ? List.of() : r.variants();
        assertDistinctCombos(variantRequests);
        ProductStatus status = r.status() == null ? ProductStatus.DRAFT : r.status();
        if (status == ProductStatus.ACTIVE && variantRequests.stream().noneMatch(v -> !Boolean.FALSE.equals(v.active()))) {
            throw new BusinessRuleException("PRODUCT_NEEDS_VARIANT",
                    "Add at least one active variant before publishing the product");
        }
        Product p = new Product();
        p.setName(r.name().trim());
        p.setSlug(resolveSlug(r.slug(), r.name(), null));
        p.setSkuBase(resolveSkuBase(r.skuBase(), category));
        p.setCategory(category);
        applyCommon(p, r.description(), r.fabric(), r.careInstructions(), r.mrp(), r.salePrice(), r.featured(),
                r.festive(), r.newArrival());
        p.setStatus(status);
        p = productRepository.save(p);
        for (VariantRequest vr : variantRequests) {
            createVariant(p, vr);
        }
        return load(p);
    }

    @Override
    @Transactional
    public AdminProductDto update(Long id, ProductUpdateRequest r) {
        Product p = find(id);
        if (r.version() != null && !r.version().equals(p.getVersion())) {
            throw new ConflictException("STALE_PRODUCT", "The product was changed by someone else; reload and retry");
        }
        validatePrices(r.mrp(), r.salePrice());
        for (ProductVariant v : variantRepository.findByProductIdOrderByIdAsc(id)) {
            if (v.getPriceOverride() != null && v.getPriceOverride().compareTo(r.mrp()) > 0) {
                throw new BadRequestException("INVALID_PRICE",
                        "Variant " + v.getSku() + " has a price override above the new MRP");
            }
        }
        p.setCategory(category(r.categoryId()));
        p.setName(r.name().trim());
        if (r.slug() != null && !r.slug().isBlank() && !SlugUtil.slugify(r.slug()).equals(p.getSlug())) {
            p.setSlug(resolveSlug(r.slug(), r.name(), id));
        }
        applyCommon(p, r.description(), r.fabric(), r.careInstructions(), r.mrp(), r.salePrice(), r.featured(),
                r.festive(), r.newArrival());
        if (r.status() != null && r.status() != p.getStatus()) {
            applyStatus(p, r.status());
        }
        productRepository.save(p);
        return load(p);
    }

    @Override
    @Transactional
    public AdminProductDto updateStatus(Long id, ProductStatus status) {
        Product p = find(id);
        applyStatus(p, status);
        productRepository.save(p);
        return load(p);
    }

    @Override
    @Transactional
    public DeleteResultDto delete(Long id) {
        Product p = find(id);
        if (lookupRepository.countOrderLinesOfProduct(id) > 0) {
            p.setStatus(ProductStatus.ARCHIVED);
            productRepository.save(p);
            return new DeleteResultDto(id, false, true);
        }
        List<Long> assetIds = imageRepository.findByProductIdOrderBySortOrderAscIdAsc(id).stream()
                .filter(i -> i.getMediaAsset() != null)
                .map(i -> i.getMediaAsset().getId())
                .distinct()
                .toList();
        lookupRepository.deleteProductById(id);
        assetIds.forEach(mediaService::purgeIfUnreferenced);
        return new DeleteResultDto(id, true, false);
    }

    private void applyStatus(Product p, ProductStatus status) {
        if (status == ProductStatus.ACTIVE
                && variantRepository.findByProductIdAndActiveTrueOrderByIdAsc(p.getId()).isEmpty()) {
            throw new BusinessRuleException("PRODUCT_NEEDS_VARIANT",
                    "Add at least one active variant before publishing the product");
        }
        p.setStatus(status);
    }

    private void applyCommon(Product p, String description, String fabric, String care, BigDecimal mrp,
            BigDecimal sale, Boolean featured, Boolean festive, Boolean newArrival) {
        p.setDescription(blankToNull(description));
        p.setFabric(blankToNull(fabric));
        p.setCareInstructions(blankToNull(care));
        p.setMrp(MoneyUtil.of(mrp));
        p.setSalePrice(MoneyUtil.of(sale));
        p.setDiscountPct(MoneyUtil.discountPercent(mrp, sale));
        p.setFeatured(Boolean.TRUE.equals(featured));
        p.setFestive(Boolean.TRUE.equals(festive));
        p.setNewArrival(Boolean.TRUE.equals(newArrival));
    }

    // ---- variants --------------------------------------------------------------------------------------

    @Override
    @Transactional
    public AdminProductDto addVariant(Long productId, VariantRequest request) {
        Product p = find(productId);
        createVariant(p, request);
        return load(p);
    }

    @Override
    @Transactional
    public AdminProductDto updateVariant(Long productId, Long variantId, VariantUpdateRequest r) {
        Product p = find(productId);
        ProductVariant v = variant(p, variantId);
        if (r.sku() != null && !r.sku().isBlank()) {
            String sku = r.sku().trim().toUpperCase(Locale.ROOT);
            if (!sku.equals(v.getSku())) {
                variantRepository.findBySku(sku).filter(other -> !other.getId().equals(v.getId())).ifPresent(o -> {
                    throw new ConflictException("SKU_TAKEN", "SKU '" + sku + "' is already used");
                });
                v.setSku(sku);
            }
        }
        if (r.priceOverride() != null && r.priceOverride().compareTo(p.getMrp()) > 0) {
            throw new BadRequestException("INVALID_PRICE", "A price override cannot exceed the MRP");
        }
        v.setPriceOverride(r.priceOverride() == null ? null : MoneyUtil.of(r.priceOverride()));
        if (r.active() != null) {
            v.setActive(r.active());
        }
        variantRepository.save(v);
        inventoryRepository.findByVariantId(v.getId()).ifPresent(inv -> {
            inv.setLowStockThreshold(r.lowStockThreshold());
            inventoryRepository.save(inv);
        });
        return load(p);
    }

    @Override
    @Transactional
    public AdminProductDto deactivateVariant(Long productId, Long variantId) {
        Product p = find(productId);
        ProductVariant v = variant(p, variantId);
        v.setActive(false);
        variantRepository.save(v);
        return load(p);
    }

    private ProductVariant createVariant(Product p, VariantRequest vr) {
        ProductSize size = sizeRepository.findById(vr.sizeId())
                .orElseThrow(() -> new NotFoundException("SIZE_NOT_FOUND", "Size " + vr.sizeId() + " not found"));
        ProductColor color = colorRepository.findById(vr.colorId())
                .orElseThrow(() -> new NotFoundException("COLOR_NOT_FOUND", "Colour " + vr.colorId() + " not found"));
        if (variantRepository.existsByProductIdAndSizeIdAndColorId(p.getId(), size.getId(), color.getId())) {
            throw new ConflictException("VARIANT_EXISTS",
                    "The product already has a " + size.getLabel() + " / " + color.getName() + " variant");
        }
        if (vr.priceOverride() != null && vr.priceOverride().compareTo(p.getMrp()) > 0) {
            throw new BadRequestException("INVALID_PRICE", "A price override cannot exceed the MRP");
        }
        ProductVariant v = new ProductVariant();
        v.setProduct(p);
        v.setSize(size);
        v.setColor(color);
        v.setSku(resolveVariantSku(vr.sku(), p, size, color));
        v.setPriceOverride(vr.priceOverride() == null ? null : MoneyUtil.of(vr.priceOverride()));
        v.setActive(!Boolean.FALSE.equals(vr.active()));
        v = variantRepository.save(v);
        inventoryService.initialize(v, vr.initialStock() == null ? 0 : vr.initialStock(), vr.lowStockThreshold());
        return v;
    }

    private String resolveVariantSku(String requested, Product p, ProductSize size, ProductColor color) {
        if (requested != null && !requested.isBlank()) {
            String sku = requested.trim().toUpperCase(Locale.ROOT);
            if (variantRepository.existsBySku(sku)) {
                throw new ConflictException("SKU_TAKEN", "SKU '" + sku + "' is already used");
            }
            return sku;
        }
        String base = SkuGenerator.variantSku(p.getSkuBase(), size.getLabel(), color.getName());
        String candidate = base;
        int n = 2;
        while (variantRepository.existsBySku(candidate)) {
            String suffix = "-" + n++;
            candidate = (base.length() + suffix.length() > 60 ? base.substring(0, 60 - suffix.length()) : base)
                    + suffix;
        }
        return candidate;
    }

    private static void assertDistinctCombos(List<VariantRequest> variants) {
        Set<String> seen = new HashSet<>();
        for (VariantRequest v : variants) {
            if (!seen.add(v.sizeId() + ":" + v.colorId())) {
                throw new BadRequestException("DUPLICATE_VARIANT",
                        "The same size and colour appears twice in the variants list");
            }
        }
    }

    // ---- helpers ---------------------------------------------------------------------------------------

    private Product find(Long id) {
        return productRepository.findWithCategoryById(id)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
    }

    private Category category(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("CATEGORY_NOT_FOUND", "Category " + id + " not found"));
    }

    private ProductVariant variant(Product p, Long variantId) {
        return variantRepository.findById(variantId)
                .filter(v -> v.getProduct().getId().equals(p.getId()))
                .orElseThrow(() -> new NotFoundException("VARIANT_NOT_FOUND", "Variant not found"));
    }

    private static void validatePrices(BigDecimal mrp, BigDecimal sale) {
        if (sale.compareTo(mrp) > 0) {
            throw new BadRequestException("INVALID_PRICE", "The sale price cannot be higher than the MRP");
        }
    }

    private String resolveSlug(String requested, String name, Long ownId) {
        if (requested != null && !requested.isBlank()) {
            String slug = SlugUtil.slugify(requested);
            boolean taken = RESERVED_SLUGS.contains(slug)
                    || (ownId == null ? productRepository.existsBySlug(slug)
                            : productRepository.existsBySlugAndIdNot(slug, ownId));
            if (taken) {
                throw new ConflictException("SLUG_TAKEN", "Another product already uses the slug '" + slug + "'");
            }
            return slug;
        }
        return SlugUtil.uniqueSlug(name, s -> RESERVED_SLUGS.contains(s) || productRepository.existsBySlug(s));
    }

    private String resolveSkuBase(String requested, Category category) {
        if (requested != null && !requested.isBlank()) {
            String sku = requested.trim().toUpperCase(Locale.ROOT);
            if (!SKU_BASE.matcher(sku).matches()) {
                throw new BadRequestException("INVALID_SKU",
                        "skuBase must be 3-40 characters: letters, digits and hyphens");
            }
            if (productRepository.existsBySkuBase(sku)) {
                throw new ConflictException("SKU_TAKEN", "SKU base '" + sku + "' is already used");
            }
            return sku;
        }
        for (int i = 0; i < 20; i++) {
            String candidate = SkuGenerator.productBase(category.getName());
            if (!productRepository.existsBySkuBase(candidate)) {
                return candidate;
            }
        }
        throw new ConflictException("SKU_GENERATION_FAILED", "Could not generate a unique SKU, please retry");
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
