package com.maandhaga.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.ProductImage;

public interface ProductImageRepository extends JpaRepository<ProductImage, Long> {

    List<ProductImage> findByProductIdOrderBySortOrderAscIdAsc(Long productId);

    /** Images for many products at once (product cards); order by product then position. */
    @Query("select i from ProductImage i where i.product.id in :productIds order by i.product.id asc, i.sortOrder asc, i.id asc")
    List<ProductImage> findByProductIds(@Param("productIds") Collection<Long> productIds);

    long countByProductId(Long productId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ProductImage i set i.primary = false where i.product.id = :productId and i.primary = true")
    int clearPrimaryForProduct(@Param("productId") Long productId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from ProductImage i where i.product.id = :productId")
    int deleteByProductId(@Param("productId") Long productId);
}
