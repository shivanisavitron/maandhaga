package com.maandhaga.repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Refund;
import com.maandhaga.entity.enums.RefundStatus;

public interface RefundRepository extends JpaRepository<Refund, Long>, JpaSpecificationExecutor<Refund> {

    /** Added by the returns task. */
    List<Refund> findByReturnRequestIdOrderByIdAsc(Long returnId);

    /** Added by the returns task. */
    boolean existsByProviderRefundId(String providerRefundId);

    /** Added by the returns task: admin refund list, all filters optional (status, return, lower-case LIKE pattern). */
    default Page<Refund> searchAdmin(RefundStatus status, Long returnId, String pattern, Pageable pageable) {
        return findAll(RefundSpecifications.adminSearch(status, returnId, pattern), pageable);
    }

    List<Refund> findByOrderIdOrderByIdAsc(Long orderId);

    List<Refund> findByPaymentIdOrderByIdAsc(Long paymentId);

    Optional<Refund> findFirstByReturnRequestIdOrderByIdDesc(Long returnId);

    @EntityGraph(attributePaths = {"order", "payment"})
    Page<Refund> findByStatus(RefundStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"order", "payment"})
    Page<Refund> findAllBy(Pageable pageable);

    /** Sum of refunds of a payment in the given statuses (e.g. everything not FAILED), to cap new refunds. */
    @Query("select coalesce(sum(r.amount), 0) from Refund r where r.payment.id = :paymentId and r.status in :statuses")
    BigDecimal sumAmountByPaymentIdAndStatusIn(@Param("paymentId") Long paymentId,
            @Param("statuses") Collection<RefundStatus> statuses);
}
