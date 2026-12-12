package com.maandhaga.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Inventory;

import jakarta.persistence.LockModeType;

public interface InventoryRepository extends JpaRepository<Inventory, Long> {

    Optional<Inventory> findByVariantId(Long variantId);

    List<Inventory> findByVariantIdIn(Collection<Long> variantIds);

    /**
     * Row-locks (SELECT ... FOR UPDATE) the inventory rows of the given variants. Rows are returned and locked
     * in ascending variant id order, which every caller must use to avoid deadlocks. Requires an active
     * transaction.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Inventory i where i.variant.id in :variantIds order by i.variant.id asc")
    List<Inventory> lockByVariantIdsOrderByVariantIdAsc(@Param("variantIds") Collection<Long> variantIds);

    /** Single-row variant of the locking lookup. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Inventory i where i.variant.id = :variantId")
    Optional<Inventory> lockByVariantId(@Param("variantId") Long variantId);

    /**
     * Rows whose available stock (onHand - reserved) is at or below their own threshold, falling back to the
     * given default (setting inventory.lowStockThreshold). Variant, product, size and colour are loaded.
     */
    @EntityGraph(attributePaths = {"variant", "variant.product", "variant.size", "variant.color"})
    @Query(value = "select i from Inventory i where (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold) "
            + "and i.variant.active = true order by (i.onHand - i.reserved) asc, i.id asc",
            countQuery = "select count(i) from Inventory i where (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold) "
            + "and i.variant.active = true")
    Page<Inventory> findLowStock(@Param("defaultThreshold") int defaultThreshold, Pageable pageable);

    /** Total available units across the active variants of a product. */
    @Query("select coalesce(sum(i.onHand - i.reserved), 0) from Inventory i where i.variant.product.id = :productId "
            + "and i.variant.active = true")
    long sumAvailableByProductId(@Param("productId") Long productId);

    /** Inventory rows (with variant, size and colour) of one product for the admin screen. */
    @EntityGraph(attributePaths = {"variant", "variant.size", "variant.color"})
    List<Inventory> findByVariantProductIdOrderByVariantIdAsc(Long productId);
}
