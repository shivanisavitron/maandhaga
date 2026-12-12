package com.maandhaga.service.impl;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import jakarta.persistence.EntityManager;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.InventoryMovement;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.InventoryMovementType;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.InventoryMovementRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

@Service
public class InventoryServiceImpl implements InventoryService {

    public static final String OUT_OF_STOCK = "OUT_OF_STOCK";

    private final InventoryRepository inventoryRepository;
    private final InventoryMovementRepository movementRepository;
    private final CatalogLookupRepository lookupRepository;
    private final SiteSettingsService settings;
    private final CatalogMapper mapper;
    private final EntityManager entityManager;

    public InventoryServiceImpl(InventoryRepository inventoryRepository,
            InventoryMovementRepository movementRepository, CatalogLookupRepository lookupRepository,
            SiteSettingsService settings, CatalogMapper mapper, EntityManager entityManager) {
        this.inventoryRepository = inventoryRepository;
        this.movementRepository = movementRepository;
        this.lookupRepository = lookupRepository;
        this.settings = settings;
        this.mapper = mapper;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void reserve(Map<Long, Integer> variantQty) {
        reserve(variantQty, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void reserve(Map<Long, Integer> variantQty, String reference) {
        apply(variantQty, reference, InventoryMovementType.RESERVE, (inv, q) -> {
            requireAvailable(inv, q);
            inv.setReserved(inv.getReserved() + q);
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void release(Map<Long, Integer> variantQty) {
        release(variantQty, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void release(Map<Long, Integer> variantQty, String reference) {
        apply(variantQty, reference, InventoryMovementType.RELEASE, (inv, q) -> {
            requireReserved(inv, q, "release");
            inv.setReserved(inv.getReserved() - q);
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void commit(Map<Long, Integer> variantQty) {
        commit(variantQty, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void commit(Map<Long, Integer> variantQty, String reference) {
        apply(variantQty, reference, InventoryMovementType.COMMIT, (inv, q) -> {
            requireReserved(inv, q, "commit");
            inv.setReserved(inv.getReserved() - q);
            inv.setOnHand(inv.getOnHand() - q);
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void commitDirect(Map<Long, Integer> variantQty) {
        commitDirect(variantQty, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void commitDirect(Map<Long, Integer> variantQty, String reference) {
        apply(variantQty, reference, InventoryMovementType.COMMIT, (inv, q) -> {
            requireAvailable(inv, q);
            inv.setOnHand(inv.getOnHand() - q);
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void restock(Map<Long, Integer> variantQty) {
        restock(variantQty, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void restock(Map<Long, Integer> variantQty, String reference) {
        apply(variantQty, reference, InventoryMovementType.RESTOCK, (inv, q) -> inv.setOnHand(inv.getOnHand() + q));
    }

    @Override
    @Transactional
    public InventoryDto adjust(long variantId, int delta, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new BadRequestException("REASON_REQUIRED", "A reason is required for a stock adjustment");
        }
        if (delta == 0) {
            throw new BadRequestException("INVALID_DELTA", "The adjustment must not be zero");
        }
        Inventory inv = inventoryRepository.lockByVariantId(variantId)
                .orElseThrow(() -> new NotFoundException("VARIANT_NOT_FOUND", "Variant " + variantId + " not found"));
        entityManager.refresh(inv);
        long result = (long) inv.getOnHand() + delta;
        if (result < inv.getReserved()) {
            throw new BusinessRuleException("INSUFFICIENT_STOCK", result < 0
                    ? "Stock cannot go below zero (on hand " + inv.getOnHand() + ")"
                    : "Stock cannot go below the reserved quantity (" + inv.getReserved() + ")");
        }
        if (result > Integer.MAX_VALUE / 2) {
            throw new BadRequestException("INVALID_DELTA", "The resulting stock is unrealistically large");
        }
        inv.setOnHand((int) result);
        inventoryRepository.save(inv);
        movementRepository.save(movement(inv, InventoryMovementType.ADJUST, delta, null, reason.trim()));
        return mapper.toInventory(lookupRepository.findDetailedByVariantId(variantId).orElseThrow(),
                settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD));
    }

    @Override
    @Transactional
    public void initialize(ProductVariant variant, int initialStock, Integer lowStockThreshold) {
        if (initialStock < 0) {
            throw new BadRequestException("INVALID_STOCK", "Initial stock cannot be negative");
        }
        Inventory inv = new Inventory();
        inv.setVariant(variant);
        inv.setOnHand(initialStock);
        inv.setReserved(0);
        inv.setLowStockThreshold(lowStockThreshold);
        inv = inventoryRepository.save(inv);
        if (initialStock > 0) {
            movementRepository.save(movement(inv, InventoryMovementType.ADJUST, initialStock, null, "Initial stock"));
        }
    }

    // ------------------------------------------------------------------------------------------------------

    @FunctionalInterface
    private interface StockChange {
        void apply(Inventory inventory, int quantity);
    }

    /**
     * Validates the quantities, locks all rows in ascending variant id order, applies the change row by row and
     * appends the ledger rows. Any failure throws before the transaction can commit a partial change.
     */
    private void apply(Map<Long, Integer> variantQty, String reference, InventoryMovementType type,
            StockChange change) {
        if (variantQty == null || variantQty.isEmpty()) {
            return;
        }
        Map<Long, Integer> sorted = new TreeMap<>();
        for (Map.Entry<Long, Integer> e : variantQty.entrySet()) {
            Integer q = e.getValue();
            if (e.getKey() == null || q == null || q <= 0) {
                throw new BadRequestException("INVALID_QUANTITY", "Quantities must be positive");
            }
            sorted.put(e.getKey(), q);
        }
        List<Inventory> rows = inventoryRepository.lockByVariantIdsOrderByVariantIdAsc(sorted.keySet());
        Map<Long, Inventory> byVariant = new LinkedHashMap<>();
        for (Inventory inv : rows) {
            // A row loaded earlier in the caller's transaction would be returned as the stale managed instance
            // (a locking query does not overwrite already loaded state), so re-read the locked row.
            entityManager.refresh(inv);
            byVariant.put(inv.getVariant().getId(), inv);
        }
        for (Long variantId : sorted.keySet()) {
            if (!byVariant.containsKey(variantId)) {
                throw new NotFoundException("VARIANT_NOT_FOUND", "Variant " + variantId + " has no inventory");
            }
        }
        List<InventoryMovement> ledger = new ArrayList<>(sorted.size());
        Map<Long, int[]> snapshot = new LinkedHashMap<>();
        byVariant.forEach((id, inv) -> snapshot.put(id, new int[] {inv.getOnHand(), inv.getReserved()}));
        try {
            for (Map.Entry<Long, Integer> e : sorted.entrySet()) {
                Inventory inv = byVariant.get(e.getKey());
                change.apply(inv, e.getValue());
                ledger.add(movement(inv, type, e.getValue(), reference, null));
            }
        } catch (RuntimeException ex) {
            // all-or-nothing even if a caller swallows the exception and keeps using the transaction
            byVariant.forEach((id, inv) -> {
                inv.setOnHand(snapshot.get(id)[0]);
                inv.setReserved(snapshot.get(id)[1]);
            });
            throw ex;
        }
        inventoryRepository.saveAll(byVariant.values());
        movementRepository.saveAll(ledger);
    }

    private static void requireAvailable(Inventory inv, int quantity) {
        if (inv.available() < quantity) {
            throw new BusinessRuleException(OUT_OF_STOCK, "Only " + Math.max(0, inv.available())
                    + " unit(s) left for variant " + inv.getVariant().getId());
        }
    }

    private static void requireReserved(Inventory inv, int quantity, String action) {
        if (inv.getReserved() < quantity) {
            throw new BusinessRuleException("INVALID_RESERVATION", "Cannot " + action + " " + quantity
                    + " unit(s) of variant " + inv.getVariant().getId() + ": only " + inv.getReserved()
                    + " reserved");
        }
    }

    private InventoryMovement movement(Inventory inv, InventoryMovementType type, int quantity, String reference,
            String note) {
        InventoryMovement m = new InventoryMovement();
        m.setVariant(inv.getVariant());
        m.setType(type);
        m.setQuantity(quantity);
        m.setReference(reference);
        m.setNote(note);
        m.setActorUserId(CurrentUser.id());
        return m;
    }
}
