package com.maandhaga.service.impl;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.dto.response.InventoryMovementDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.InventoryMovementRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.InventoryAdminService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.spec.ProductSpecifications;

@Service
@Transactional(readOnly = true)
public class InventoryAdminServiceImpl implements InventoryAdminService {

    private static final int MAX_PAGE_SIZE = 100;

    private final CatalogLookupRepository lookupRepository;
    private final InventoryRepository inventoryRepository;
    private final InventoryMovementRepository movementRepository;
    private final ProductVariantRepository variantRepository;
    private final SiteSettingsService settings;
    private final CatalogMapper mapper;

    public InventoryAdminServiceImpl(CatalogLookupRepository lookupRepository, InventoryRepository inventoryRepository,
            InventoryMovementRepository movementRepository, ProductVariantRepository variantRepository,
            SiteSettingsService settings, CatalogMapper mapper) {
        this.lookupRepository = lookupRepository;
        this.inventoryRepository = inventoryRepository;
        this.movementRepository = movementRepository;
        this.variantRepository = variantRepository;
        this.settings = settings;
        this.mapper = mapper;
    }

    @Override
    public PageResponse<InventoryDto> list(String q, boolean lowOnly, int page, int size) {
        int threshold = settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD);
        String pattern = q == null || q.isBlank() ? "%" : ProductSpecifications.likePattern(q);
        var result = lookupRepository.searchInventory(pattern, lowOnly, threshold, pageable(page, size));
        return PageResponse.of(result, inv -> mapper.toInventory(inv, threshold));
    }

    @Override
    public PageResponse<InventoryDto> lowStock(int page, int size) {
        int threshold = settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD);
        var result = inventoryRepository.findLowStock(threshold, pageable(page, size));
        return PageResponse.of(result, inv -> mapper.toInventory(inv, threshold));
    }

    @Override
    public PageResponse<InventoryMovementDto> movements(Long variantId, int page, int size) {
        if (!variantRepository.existsById(variantId)) {
            throw new NotFoundException("VARIANT_NOT_FOUND", "Variant not found");
        }
        return PageResponse.of(movementRepository.findByVariantIdOrderByCreatedAtDescIdDesc(variantId,
                pageable(page, size)), mapper::toMovement);
    }

    private static PageRequest pageable(int page, int size) {
        return PageRequest.of(Math.max(0, page), size <= 0 ? 20 : Math.min(size, MAX_PAGE_SIZE));
    }
}
