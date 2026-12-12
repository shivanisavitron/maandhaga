package com.maandhaga.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.ProductVariant;

public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    /** Variants with size, colour and product loaded (cart / checkout / order snapshot). */
    @EntityGraph(attributePaths = {"product", "size", "color"})
    List<ProductVariant> findWithDetailsByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = {"product", "size", "color"})
    Optional<ProductVariant> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"size", "color"})
    List<ProductVariant> findByProductIdOrderByIdAsc(Long productId);

    @EntityGraph(attributePaths = {"size", "color"})
    List<ProductVariant> findByProductIdAndActiveTrueOrderByIdAsc(Long productId);

    @EntityGraph(attributePaths = {"size", "color"})
    List<ProductVariant> findByProductIdIn(Collection<Long> productIds);

    Optional<ProductVariant> findBySku(String sku);

    boolean existsBySku(String sku);

    Optional<ProductVariant> findByProductIdAndSizeIdAndColorId(Long productId, Long sizeId, Long colorId);

    boolean existsByProductIdAndSizeIdAndColorId(Long productId, Long sizeId, Long colorId);

    long countByProductId(Long productId);

    boolean existsBySizeId(Long sizeId);

    boolean existsByColorId(Long colorId);
}
