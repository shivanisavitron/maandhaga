package com.maandhaga.service.impl;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ProductSearchCriteria;
import com.maandhaga.dto.response.FilterOptionsDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductDetailDto;
import com.maandhaga.dto.response.ProductSuggestionDto;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.CatalogQueryService;
import com.maandhaga.service.ProductService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

@Service
@Transactional(readOnly = true)
public class ProductServiceImpl implements ProductService {

    private static final int RELATED_MAX = 24;
    private static final int SUGGEST_LIMIT = 8;

    private final ProductRepository productRepository;
    private final ProductImageRepository imageRepository;
    private final ProductVariantRepository variantRepository;
    private final InventoryRepository inventoryRepository;
    private final CatalogLookupRepository lookupRepository;
    private final CatalogQueryService queryService;
    private final SiteSettingsService settings;
    private final CatalogMapper mapper;

    public ProductServiceImpl(ProductRepository productRepository, ProductImageRepository imageRepository,
            ProductVariantRepository variantRepository, InventoryRepository inventoryRepository,
            CatalogLookupRepository lookupRepository, CatalogQueryService queryService,
            SiteSettingsService settings, CatalogMapper mapper) {
        this.productRepository = productRepository;
        this.imageRepository = imageRepository;
        this.variantRepository = variantRepository;
        this.inventoryRepository = inventoryRepository;
        this.lookupRepository = lookupRepository;
        this.queryService = queryService;
        this.settings = settings;
        this.mapper = mapper;
    }

    @Override
    public PageResponse<ProductCardDto> list(ProductSearchCriteria criteria) {
        return queryService.search(criteria);
    }

    @Override
    public ProductDetailDto getBySlug(String slug) {
        Product p = productRepository.findWithCategoryBySlugAndStatus(slug, ProductStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
        List<ProductVariant> variants = variantRepository.findByProductIdAndActiveTrueOrderByIdAsc(p.getId());
        Map<Long, Inventory> inventories = new HashMap<>();
        if (!variants.isEmpty()) {
            for (Inventory inv : inventoryRepository
                    .findByVariantIdIn(variants.stream().map(ProductVariant::getId).toList())) {
                inventories.put(inv.getVariant().getId(), inv);
            }
        }
        int cap = settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM);
        int lowStock = settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD);
        return mapper.toDetail(p, p.getCategory(), imageRepository.findByProductIdOrderBySortOrderAscIdAsc(p.getId()),
                variants, inventories, cap, lowStock);
    }

    @Override
    public List<ProductCardDto> related(String slug, int limit) {
        Product p = productRepository.findBySlug(slug)
                .filter(x -> x.getStatus() == ProductStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
        return queryService.related(p.getId(), p.getCategory().getId(), Math.min(Math.max(limit, 1), RELATED_MAX));
    }

    @Override
    public List<ProductSuggestionDto> suggest(String q) {
        return queryService.suggest(q, SUGGEST_LIMIT);
    }

    @Override
    public FilterOptionsDto filterOptions() {
        return new FilterOptionsDto(
                lookupRepository.findSizesInUse(ProductStatus.ACTIVE).stream().map(mapper::toSize).toList(),
                lookupRepository.findColorsInUse(ProductStatus.ACTIVE).stream().map(mapper::toColor).toList(),
                MoneyUtil.of(productRepository.minSalePrice(ProductStatus.ACTIVE)),
                MoneyUtil.of(productRepository.maxSalePrice(ProductStatus.ACTIVE)));
    }
}
