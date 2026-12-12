package com.maandhaga.service;

import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.dto.response.InventoryMovementDto;
import com.maandhaga.dto.response.PageResponse;

/** Admin stock screens: list/search, low stock and the movement history (adjustments go through InventoryService). */
public interface InventoryAdminService {

    /** q matches product name, product SKU base or variant SKU; lowOnly keeps rows at or below their threshold. */
    PageResponse<InventoryDto> list(String q, boolean lowOnly, int page, int size);

    /** Active variants whose available stock is at or below the threshold, lowest stock first. */
    PageResponse<InventoryDto> lowStock(int page, int size);

    PageResponse<InventoryMovementDto> movements(Long variantId, int page, int size);
}
