package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.InventoryMovement;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.InventoryMovementType;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.InventoryMovementRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.impl.InventoryServiceImpl;

/** Pure unit coverage of the stock rules of PLAN section 6 (the DB-level race is in InventoryConcurrencyTest). */
class InventoryServiceTest {

    private InventoryRepository inventoryRepository;
    private InventoryMovementRepository movementRepository;
    private CatalogLookupRepository lookupRepository;
    private InventoryServiceImpl service;
    private jakarta.persistence.EntityManager entityManager;
    private Map<Long, Inventory> rows;

    @BeforeEach
    void setUp() {
        inventoryRepository = mock(InventoryRepository.class);
        movementRepository = mock(InventoryMovementRepository.class);
        lookupRepository = mock(CatalogLookupRepository.class);
        SiteSettingsService settings = mock(SiteSettingsService.class);
        when(settings.getInt("inventory.lowStockThreshold")).thenReturn(5);
        entityManager = mock(jakarta.persistence.EntityManager.class);
        service = new InventoryServiceImpl(inventoryRepository, movementRepository, lookupRepository, settings,
                new CatalogMapper(), entityManager);
        rows = new LinkedHashMap<>();
        when(inventoryRepository.lockByVariantIdsOrderByVariantIdAsc(anyCollection())).thenAnswer(inv -> {
            Collection<Long> ids = inv.getArgument(0);
            List<Inventory> found = new ArrayList<>();
            for (Long id : ids) {
                if (rows.containsKey(id)) {
                    found.add(rows.get(id));
                }
            }
            return found;
        });
        when(inventoryRepository.lockByVariantId(anyLong()))
                .thenAnswer(inv -> Optional.ofNullable(rows.get((Long) inv.getArgument(0))));
    }

    private Inventory stock(long variantId, int onHand, int reserved) {
        Product p = new Product();
        p.setId(100L + variantId);
        p.setName("Product " + variantId);
        ProductSize size = new ProductSize();
        size.setId(1L);
        size.setLabel("M");
        ProductColor color = new ProductColor();
        color.setId(1L);
        color.setName("Red");
        color.setHexCode("#FF0000");
        ProductVariant v = new ProductVariant();
        v.setId(variantId);
        v.setProduct(p);
        v.setSize(size);
        v.setColor(color);
        v.setSku("SKU-" + variantId);
        Inventory inv = new Inventory();
        inv.setId(variantId);
        inv.setVariant(v);
        inv.setOnHand(onHand);
        inv.setReserved(reserved);
        rows.put(variantId, inv);
        return inv;
    }

    @SuppressWarnings("unchecked")
    private List<InventoryMovement> ledger() {
        ArgumentCaptor<List<InventoryMovement>> captor = ArgumentCaptor.forClass(List.class);
        verify(movementRepository).saveAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void reserveHoldsStockAndWritesALedgerRow() {
        Inventory a = stock(1, 10, 2);
        service.reserve(Map.of(1L, 3), "MD-1");
        assertThat(a.getReserved()).isEqualTo(5);
        assertThat(a.getOnHand()).isEqualTo(10);
        assertThat(a.available()).isEqualTo(5);
        InventoryMovement m = ledger().get(0);
        assertThat(m.getType()).isEqualTo(InventoryMovementType.RESERVE);
        assertThat(m.getQuantity()).isEqualTo(3);
        assertThat(m.getReference()).isEqualTo("MD-1");
        assertThat(m.getVariant().getId()).isEqualTo(1L);
    }

    @Test
    void reserveBeyondAvailableFailsWithOutOfStockAndChangesNothing() {
        Inventory a = stock(1, 10, 8);
        Inventory b = stock(2, 10, 0);
        assertThatThrownBy(() -> service.reserve(Map.of(1L, 3, 2L, 1)))
                .isInstanceOfSatisfying(BusinessRuleException.class, e -> assertThat(e.getCode()).isEqualTo("OUT_OF_STOCK"));
        // the whole request is atomic: the failing line stops everything before anything is saved and restores memory
        verify(movementRepository, never()).saveAll(any());
        verify(inventoryRepository, never()).saveAll(any());
        assertThat(a.getReserved()).isEqualTo(8);
        assertThat(b.getReserved()).isZero();
    }

    @Test
    void releaseReturnsReservedUnitsAndCannotGoBelowZero() {
        Inventory a = stock(1, 10, 4);
        service.release(Map.of(1L, 3));
        assertThat(a.getReserved()).isEqualTo(1);
        assertThat(ledger().get(0).getType()).isEqualTo(InventoryMovementType.RELEASE);

        assertThatThrownBy(() -> service.release(Map.of(1L, 2)))
                .isInstanceOfSatisfying(BusinessRuleException.class,
                        e -> assertThat(e.getCode()).isEqualTo("INVALID_RESERVATION"));
        assertThat(a.getReserved()).isEqualTo(1);
    }

    @Test
    void commitTurnsAReservationIntoASale() {
        Inventory a = stock(1, 10, 4);
        service.commit(Map.of(1L, 3), "MD-9");
        assertThat(a.getOnHand()).isEqualTo(7);
        assertThat(a.getReserved()).isEqualTo(1);
        InventoryMovement m = ledger().get(0);
        assertThat(m.getType()).isEqualTo(InventoryMovementType.COMMIT);
        assertThat(m.getQuantity()).isEqualTo(3);

        assertThatThrownBy(() -> service.commit(Map.of(1L, 2)))
                .isInstanceOf(BusinessRuleException.class);
        assertThat(a.getOnHand()).isEqualTo(7);
    }

    @Test
    void commitDirectSellsFromAvailableStockOnly() {
        Inventory a = stock(1, 5, 2);
        service.commitDirect(Map.of(1L, 3));
        assertThat(a.getOnHand()).isEqualTo(2);
        assertThat(a.getReserved()).isEqualTo(2);
        assertThat(a.available()).isZero();

        assertThatThrownBy(() -> service.commitDirect(Map.of(1L, 1)))
                .isInstanceOfSatisfying(BusinessRuleException.class, e -> assertThat(e.getCode()).isEqualTo("OUT_OF_STOCK"));
        assertThat(a.getOnHand()).isEqualTo(2);
    }

    @Test
    void restockAddsUnitsBack() {
        Inventory a = stock(1, 2, 0);
        service.restock(Map.of(1L, 4), "MD-5");
        assertThat(a.getOnHand()).isEqualTo(6);
        assertThat(ledger().get(0).getType()).isEqualTo(InventoryMovementType.RESTOCK);
    }

    @Test
    void rowsAreLockedInAscendingVariantOrderWhateverTheInputOrder() {
        stock(7, 5, 0);
        stock(3, 5, 0);
        stock(5, 5, 0);
        Map<Long, Integer> unordered = new LinkedHashMap<>();
        unordered.put(7L, 1);
        unordered.put(3L, 1);
        unordered.put(5L, 1);
        service.reserve(unordered);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<Long>> captor = ArgumentCaptor.forClass(Collection.class);
        verify(inventoryRepository).lockByVariantIdsOrderByVariantIdAsc(captor.capture());
        assertThat(new ArrayList<>(captor.getValue())).containsExactly(3L, 5L, 7L);
        assertThat(ledger()).extracting(m -> m.getVariant().getId()).containsExactly(3L, 5L, 7L);
    }

    @Test
    void lockedRowsAreRefreshedSoStaleEntitiesFromTheCallersTransactionAreNotUsed() {
        Inventory a = stock(1, 10, 0);
        service.reserve(Map.of(1L, 1));
        verify(entityManager).refresh(a);
    }

    @Test
    void invalidInputIsRejectedBeforeAnyLocking() {
        assertThatThrownBy(() -> service.reserve(Map.of(1L, 0))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.commitDirect(Map.of(1L, -2))).isInstanceOf(BadRequestException.class);
        Map<Long, Integer> nullQty = new LinkedHashMap<>();
        nullQty.put(1L, null);
        assertThatThrownBy(() -> service.restock(nullQty)).isInstanceOf(BadRequestException.class);
        verify(inventoryRepository, never()).lockByVariantIdsOrderByVariantIdAsc(anyCollection());
        service.reserve(Map.of());
        service.release(null);
    }

    @Test
    void unknownVariantIsNotFound() {
        assertThatThrownBy(() -> service.reserve(Map.of(404L, 1)))
                .isInstanceOfSatisfying(NotFoundException.class, e -> assertThat(e.getCode()).isEqualTo("VARIANT_NOT_FOUND"));
    }

    @Test
    void adjustChangesOnHandWritesTheReasonAndNeverGoesBelowReserved() {
        Inventory a = stock(1, 10, 4);
        when(lookupRepository.findDetailedByVariantId(1L)).thenReturn(Optional.of(a));

        InventoryDto dto = service.adjust(1L, -6, "  Damaged in storage ");
        assertThat(a.getOnHand()).isEqualTo(4);
        assertThat(dto.onHand()).isEqualTo(4);
        assertThat(dto.reserved()).isEqualTo(4);
        assertThat(dto.available()).isZero();
        assertThat(dto.lowStock()).isTrue();
        ArgumentCaptor<InventoryMovement> captor = ArgumentCaptor.forClass(InventoryMovement.class);
        verify(movementRepository).save(captor.capture());
        assertThat(captor.getValue().getType()).isEqualTo(InventoryMovementType.ADJUST);
        assertThat(captor.getValue().getQuantity()).isEqualTo(-6);
        assertThat(captor.getValue().getNote()).isEqualTo("Damaged in storage");

        assertThatThrownBy(() -> service.adjust(1L, -1, "too far"))
                .isInstanceOfSatisfying(BusinessRuleException.class,
                        e -> assertThat(e.getCode()).isEqualTo("INSUFFICIENT_STOCK"));
        assertThat(a.getOnHand()).isEqualTo(4);

        service.adjust(1L, 20, "Supplier delivery");
        assertThat(a.getOnHand()).isEqualTo(24);
    }

    @Test
    void adjustRequiresAReasonANonZeroDeltaAndAKnownVariant() {
        stock(1, 10, 0);
        assertThatThrownBy(() -> service.adjust(1L, 1, null))
                .isInstanceOfSatisfying(BadRequestException.class, e -> assertThat(e.getCode()).isEqualTo("REASON_REQUIRED"));
        assertThatThrownBy(() -> service.adjust(1L, 1, "   ")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.adjust(1L, 0, "nothing"))
                .isInstanceOfSatisfying(BadRequestException.class, e -> assertThat(e.getCode()).isEqualTo("INVALID_DELTA"));
        assertThatThrownBy(() -> service.adjust(99L, 1, "ghost")).isInstanceOf(NotFoundException.class);
        verify(movementRepository, never()).save(any());
    }

    @Test
    void initializeCreatesTheRowAndAnAdjustLedgerEntryOnlyForPositiveStock() {
        when(inventoryRepository.save(any(Inventory.class))).thenAnswer(inv -> inv.getArgument(0));
        ProductVariant v = new ProductVariant();
        v.setId(11L);

        service.initialize(v, 0, 3);
        verify(movementRepository, never()).save(any());

        service.initialize(v, 12, null);
        ArgumentCaptor<InventoryMovement> captor = ArgumentCaptor.forClass(InventoryMovement.class);
        verify(movementRepository).save(captor.capture());
        assertThat(captor.getValue().getQuantity()).isEqualTo(12);
        assertThat(captor.getValue().getNote()).isEqualTo("Initial stock");

        assertThatThrownBy(() -> service.initialize(v, -1, null)).isInstanceOf(BadRequestException.class);
    }
}
