package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.CollectionProduct;

public interface CollectionProductRepository extends JpaRepository<CollectionProduct, Long> {

    /** Members of a collection in display order, product loaded. */
    @EntityGraph(attributePaths = "product")
    List<CollectionProduct> findByCollectionIdOrderBySortOrderAscIdAsc(Long collectionId);

    Optional<CollectionProduct> findByCollectionIdAndProductId(Long collectionId, Long productId);

    boolean existsByCollectionIdAndProductId(Long collectionId, Long productId);

    long countByCollectionId(Long collectionId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CollectionProduct cp where cp.collection.id = :collectionId")
    int deleteByCollectionId(@Param("collectionId") Long collectionId);
}
