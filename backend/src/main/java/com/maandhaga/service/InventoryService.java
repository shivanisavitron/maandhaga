package com.maandhaga.service;

import java.util.Map;

import com.maandhaga.dto.response.InventoryDto;
import com.maandhaga.entity.ProductVariant;

/**
 * Stock bookkeeping per PLAN section 6. {@code onHand} is physical stock, {@code reserved} is held for unpaid
 * online orders, {@code available = onHand - reserved}.
 * <p>
 * Every method taking a {@code Map<variantId, quantity>} must run inside the caller's transaction
 * ({@code Propagation.MANDATORY}); it locks the inventory rows with {@code SELECT ... FOR UPDATE} in ascending
 * variant id order (so concurrent callers cannot deadlock), validates everything before changing anything, writes
 * one {@code inventory_movements} row per variant and never lets stock go negative. A failed validation throws
 * and leaves the stock untouched (the caller's transaction should roll back). The overloads with a reference
 * (e.g. the order number) store it on the ledger rows.
 */
public interface InventoryService {

    /** Holds stock: requires available >= qty (else OUT_OF_STOCK); reserved += qty. */
    void reserve(Map<Long, Integer> variantQty);

    void reserve(Map<Long, Integer> variantQty, String reference);

    /** Releases a hold: reserved -= qty. */
    void release(Map<Long, Integer> variantQty);

    void release(Map<Long, Integer> variantQty, String reference);

    /** Turns a hold into a sale: onHand -= qty and reserved -= qty. */
    void commit(Map<Long, Integer> variantQty);

    void commit(Map<Long, Integer> variantQty, String reference);

    /** Direct sale (COD): requires available >= qty (else OUT_OF_STOCK); onHand -= qty. */
    void commitDirect(Map<Long, Integer> variantQty);

    void commitDirect(Map<Long, Integer> variantQty, String reference);

    /** Puts units back on the shelf after a cancellation or return: onHand += qty. */
    void restock(Map<Long, Integer> variantQty);

    void restock(Map<Long, Integer> variantQty, String reference);

    /**
     * Admin correction: onHand += delta (negative removes). A reason is mandatory; the result may not fall below
     * the reserved quantity (so never negative). Runs in its own transaction when none exists.
     */
    InventoryDto adjust(long variantId, int delta, String reason);

    /** Creates the inventory row of a new variant (with an ADJUST ledger row when stock is above zero). */
    void initialize(ProductVariant variant, int initialStock, Integer lowStockThreshold);
}
