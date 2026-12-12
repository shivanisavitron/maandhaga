package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Coupon;

public interface CouponRepository extends JpaRepository<Coupon, Long>, JpaSpecificationExecutor<Coupon> {

    Optional<Coupon> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCaseAndIdNot(String code, Long id);

    /** Admin list; {@code pattern} is a pre-built lower-case LIKE pattern or null, {@code active} is optional. */
    default Page<Coupon> search(String pattern, Boolean active, Pageable pageable) {
        // built dynamically: "(:p is null or ...)" JPQL filters rely on the driver typing a null parameter, which
        // PostgreSQL does not always manage ("could not determine data type of parameter")
        return findAll(CouponSpecifications.adminSearch(pattern, active), pageable);
    }

    /**
     * Atomically takes one use of the coupon. Returns 1 when the global usage limit still allowed it, 0 when the
     * limit is exhausted (caller raises COUPON_USAGE_LIMIT_REACHED).
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Coupon c set c.usedCount = c.usedCount + 1 "
            + "where c.id = :id and (c.usageLimit is null or c.usedCount < c.usageLimit)")
    int incrementUsedCountIfAvailable(@Param("id") Long id);

    /** Gives a use back (order cancelled). Never goes below zero. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Coupon c set c.usedCount = c.usedCount - 1 where c.id = :id and c.usedCount > 0")
    int decrementUsedCount(@Param("id") Long id);

    // ---- added by the cart task (no clearAutomatically: callers keep their loaded entities attached) ----------

    /**
     * Same conditional update as {@link #incrementUsedCountIfAvailable} but WITHOUT clearing the persistence
     * context, so it is safe inside the checkout transaction. Returns 0 when the global limit is exhausted.
     */
    @Modifying(flushAutomatically = true)
    @Query("update Coupon c set c.usedCount = c.usedCount + 1 "
            + "where c.id = :id and (c.usageLimit is null or c.usedCount < c.usageLimit)")
    int takeUse(@Param("id") Long id);

    /** Gives a use back without clearing the persistence context. Never goes below zero. */
    @Modifying(flushAutomatically = true)
    @Query("update Coupon c set c.usedCount = c.usedCount - 1 where c.id = :id and c.usedCount > 0")
    int giveBackUse(@Param("id") Long id);

    Page<Coupon> findByActive(boolean active, Pageable pageable);

    Page<Coupon> findByCodeContainingIgnoreCaseOrDescriptionContainingIgnoreCase(String code, String description,
            Pageable pageable);

    @Query("select c from Coupon c where c.active = :active "
            + "and (lower(c.code) like :pattern or lower(c.description) like :pattern)")
    Page<Coupon> searchByActive(@Param("pattern") String pattern, @Param("active") boolean active, Pageable pageable);
}
