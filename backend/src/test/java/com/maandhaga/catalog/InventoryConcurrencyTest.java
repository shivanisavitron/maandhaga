package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.InventoryMovement;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.InventoryMovementType;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.InventoryMovementRepository;
import com.maandhaga.service.InventoryService;

/**
 * Real concurrency against PostgreSQL. This class is NOT transactional: each thread runs its own committed
 * transaction through the Spring proxy (SELECT ... FOR UPDATE row locks), exactly like checkout would.
 * Created rows are removed in {@link #cleanUp()} (variant, inventory and movements cascade from the product).
 */
class InventoryConcurrencyTest extends AbstractCatalogTest {

    private static final int THREADS = 40;
    private static final int STOCK = 10;

    @Autowired InventoryService inventoryService;
    @Autowired InventoryMovementRepository movementRepository;
    @Autowired PlatformTransactionManager transactionManager;

    private final List<Long> productIds = new ArrayList<>();
    private final List<Long> categoryIds = new ArrayList<>();

    private TransactionTemplate tx() {
        return new TransactionTemplate(transactionManager);
    }

    @AfterEach
    void cleanUp() {
        tx().executeWithoutResult(s -> {
            productIds.forEach(id -> productRepository.deleteById(id));
            productRepository.flush();
            categoryIds.forEach(id -> categoryRepository.deleteById(id));
        });
        productIds.clear();
        categoryIds.clear();
    }

    /** Commits a product with one variant per requested stock level; returns the variant ids. */
    private List<Long> createVariants(int... stocks) {
        String[] sizes = {"XS", "S", "M", "L", "XL"};
        return tx().execute(s -> {
            Category category = newCategory("Race", null, true);
            categoryIds.add(category.getId());
            Product p = newProduct(category, "Race " + random(), "1000", "800", null);
            productIds.add(p.getId());
            List<Long> ids = new ArrayList<>();
            for (int i = 0; i < stocks.length; i++) {
                ProductVariant v = newVariant(p, sizes[i], "Red", stocks[i]);
                ids.add(v.getId());
            }
            return ids;
        });
    }

    /** Runs the task in {@code THREADS} threads released at the same instant; returns once all finished. */
    private void race(int threads, java.util.function.IntConsumer task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            final int n = i;
            futures.add(pool.submit(() -> {
                ready.countDown();
                try {
                    go.await();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
                task.accept(n);
            }));
        }
        assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
        go.countDown();
        for (Future<?> f : futures) {
            f.get(120, TimeUnit.SECONDS);
        }
        pool.shutdown();
    }

    private Inventory inventory(long variantId) {
        return inventoryRepository.findByVariantId(variantId).orElseThrow();
    }

    private List<InventoryMovement> ledger(long variantId, InventoryMovementType type) {
        return movementRepository.findByVariantIdOrderByCreatedAtDescIdDesc(variantId,
                org.springframework.data.domain.PageRequest.of(0, 1000)).getContent().stream()
                .filter(m -> m.getType() == type).toList();
    }

    @Test
    void fortyThreadsRaceForTenUnitsExactlyTenCommitDirectSucceed() throws Exception {
        long variantId = createVariants(STOCK).get(0);
        AtomicInteger success = new AtomicInteger();
        AtomicInteger outOfStock = new AtomicInteger();
        List<Throwable> unexpected = java.util.Collections.synchronizedList(new ArrayList<>());

        race(THREADS, n -> {
            try {
                tx().executeWithoutResult(s ->
                        inventoryService.commitDirect(Map.of(variantId, 1), "RACE-" + n));
                success.incrementAndGet();
            } catch (BusinessRuleException e) {
                if ("OUT_OF_STOCK".equals(e.getCode())) {
                    outOfStock.incrementAndGet();
                } else {
                    unexpected.add(e);
                }
            } catch (Throwable t) {
                unexpected.add(t);
            }
        });

        assertThat(unexpected).as("no deadlocks / lock timeouts / other errors").isEmpty();
        assertThat(success.get()).as("exactly the available stock was sold").isEqualTo(STOCK);
        assertThat(outOfStock.get()).isEqualTo(THREADS - STOCK);
        Inventory inv = inventory(variantId);
        assertThat(inv.getOnHand()).isZero();
        assertThat(inv.getReserved()).isZero();
        assertThat(inv.getOnHand()).isGreaterThanOrEqualTo(0);

        List<InventoryMovement> commits = ledger(variantId, InventoryMovementType.COMMIT);
        assertThat(commits).as("one ledger row per sold unit").hasSize(STOCK);
        assertThat(commits.stream().mapToInt(InventoryMovement::getQuantity).sum()).isEqualTo(STOCK);
        assertThat(commits.stream().map(InventoryMovement::getReference).distinct().count()).isEqualTo(STOCK);
    }

    @Test
    void fortyThreadsRaceToReserveThenCommitAndRelease() throws Exception {
        long variantId = createVariants(STOCK).get(0);
        AtomicInteger reserved = new AtomicInteger();
        List<Integer> winners = java.util.Collections.synchronizedList(new ArrayList<>());
        List<Throwable> unexpected = java.util.Collections.synchronizedList(new ArrayList<>());

        race(THREADS, n -> {
            try {
                tx().executeWithoutResult(s -> inventoryService.reserve(Map.of(variantId, 1), "R-" + n));
                reserved.incrementAndGet();
                winners.add(n);
            } catch (BusinessRuleException e) {
                if (!"OUT_OF_STOCK".equals(e.getCode())) {
                    unexpected.add(e);
                }
            } catch (Throwable t) {
                unexpected.add(t);
            }
        });

        assertThat(unexpected).isEmpty();
        assertThat(reserved.get()).isEqualTo(STOCK);
        Inventory afterReserve = inventory(variantId);
        assertThat(afterReserve.getReserved()).isEqualTo(STOCK);
        assertThat(afterReserve.getOnHand()).isEqualTo(STOCK);
        assertThat(afterReserve.available()).isZero();
        assertThat(ledger(variantId, InventoryMovementType.RESERVE)).hasSize(STOCK);

        // half of the winners pay (commit), the other half give up (release), again in parallel
        race(winners.size(), i -> {
            try {
                if (i % 2 == 0) {
                    tx().executeWithoutResult(s -> inventoryService.commit(Map.of(variantId, 1), "R-" + winners.get(i)));
                } else {
                    tx().executeWithoutResult(s -> inventoryService.release(Map.of(variantId, 1), "R-" + winners.get(i)));
                }
            } catch (Throwable t) {
                unexpected.add(t);
            }
        });

        assertThat(unexpected).isEmpty();
        Inventory done = inventory(variantId);
        assertThat(done.getReserved()).isZero();
        assertThat(done.getOnHand()).as("5 committed, 5 released").isEqualTo(STOCK - STOCK / 2);
        assertThat(ledger(variantId, InventoryMovementType.COMMIT)).hasSize(STOCK / 2);
        assertThat(ledger(variantId, InventoryMovementType.RELEASE)).hasSize(STOCK / 2);
    }

    @Test
    void opposingMultiVariantOrdersNeitherDeadlockNorOversell() throws Exception {
        List<Long> ids = createVariants(15, 15);
        long a = ids.get(0);
        long b = ids.get(1);
        AtomicInteger success = new AtomicInteger();
        List<Throwable> unexpected = java.util.Collections.synchronizedList(new ArrayList<>());

        race(30, n -> {
            // half the threads list the variants A,B and half B,A: only the ascending lock order saves them
            Map<Long, Integer> lines = new java.util.LinkedHashMap<>();
            if (n % 2 == 0) {
                lines.put(a, 1);
                lines.put(b, 1);
            } else {
                lines.put(b, 1);
                lines.put(a, 1);
            }
            try {
                tx().executeWithoutResult(s -> inventoryService.commitDirect(lines, "MULTI-" + n));
                success.incrementAndGet();
            } catch (BusinessRuleException e) {
                if (!"OUT_OF_STOCK".equals(e.getCode())) {
                    unexpected.add(e);
                }
            } catch (Throwable t) {
                unexpected.add(t);
            }
        });

        assertThat(unexpected).isEmpty();
        assertThat(success.get()).isEqualTo(15);
        assertThat(inventory(a).getOnHand()).isZero();
        assertThat(inventory(b).getOnHand()).isZero();
        assertThat(ledger(a, InventoryMovementType.COMMIT)).hasSize(15);
        assertThat(ledger(b, InventoryMovementType.COMMIT)).hasSize(15);
    }

    @Test
    void aFailedMultiLineOrderLeavesEveryVariantUntouched() throws Exception {
        List<Long> ids = createVariants(5, 0);
        long plenty = ids.get(0);
        long empty = ids.get(1);
        try {
            tx().executeWithoutResult(s -> inventoryService.commitDirect(Map.of(plenty, 2, empty, 1), "ATOMIC"));
            org.junit.jupiter.api.Assertions.fail("the out-of-stock line must fail the whole order");
        } catch (BusinessRuleException e) {
            assertThat(e.getCode()).isEqualTo("OUT_OF_STOCK");
        }
        assertThat(inventory(plenty).getOnHand()).isEqualTo(5);
        assertThat(ledger(plenty, InventoryMovementType.COMMIT)).isEmpty();
    }

    @Test
    void concurrentAdjustmentsNeverLoseAnUpdateOrGoNegative() throws Exception {
        long variantId = createVariants(STOCK).get(0);
        AtomicInteger applied = new AtomicInteger();
        AtomicInteger refused = new AtomicInteger();
        List<Throwable> unexpected = java.util.Collections.synchronizedList(new ArrayList<>());

        race(THREADS, n -> {
            try {
                // 20 threads add 1, 20 threads remove 2: removals are refused once the stock is exhausted
                inventoryService.adjust(variantId, n % 2 == 0 ? 1 : -2, "race " + n);
                applied.incrementAndGet();
            } catch (BusinessRuleException e) {
                if ("INSUFFICIENT_STOCK".equals(e.getCode())) {
                    refused.incrementAndGet();
                } else {
                    unexpected.add(e);
                }
            } catch (Throwable t) {
                unexpected.add(t);
            }
        });

        assertThat(unexpected).isEmpty();
        Inventory inv = inventory(variantId);
        assertThat(inv.getOnHand()).isGreaterThanOrEqualTo(0);
        List<InventoryMovement> adjustments = ledger(variantId, InventoryMovementType.ADJUST);
        assertThat(adjustments).as("one ledger row per applied adjustment (+ initial stock is not ledgered here)")
                .hasSize(applied.get());
        assertThat(STOCK + adjustments.stream().mapToInt(InventoryMovement::getQuantity).sum())
                .as("ledger replays to the stored stock").isEqualTo(inv.getOnHand());
        assertThat(applied.get() + refused.get()).isEqualTo(THREADS);
    }
}
