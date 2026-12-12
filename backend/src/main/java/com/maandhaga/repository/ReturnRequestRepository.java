package com.maandhaga.repository;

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

import com.maandhaga.entity.ReturnRequest;
import com.maandhaga.entity.enums.ReturnStatus;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, Long>, JpaSpecificationExecutor<ReturnRequest> {

    @EntityGraph(attributePaths = {"order", "orderItem"})
    Page<ReturnRequest> findByUserId(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"order", "orderItem", "user"})
    Page<ReturnRequest> findByStatus(ReturnStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"order", "orderItem", "user"})
    Page<ReturnRequest> findAllBy(Pageable pageable);

    List<ReturnRequest> findByOrderIdOrderByIdAsc(Long orderId);

    Optional<ReturnRequest> findByIdAndUserId(Long id, Long userId);

    /** Units of an order line already tied up in non-terminal-rejected requests (guards over-returning). */
    @Query("select coalesce(sum(r.quantity), 0) from ReturnRequest r "
            + "where r.orderItem.id = :orderItemId and r.status not in :excluded")
    long sumQuantityByOrderItemExcludingStatuses(@Param("orderItemId") Long orderItemId,
            @Param("excluded") Collection<ReturnStatus> excluded);

    long countByStatus(ReturnStatus status);

    /** Added by the returns task: admin return list, filters optional (status, lower-case LIKE pattern). */
    default Page<ReturnRequest> searchAdmin(ReturnStatus status, String pattern, Pageable pageable) {
        return findAll(ReturnSpecifications.adminSearch(status, pattern), pageable);
    }}
