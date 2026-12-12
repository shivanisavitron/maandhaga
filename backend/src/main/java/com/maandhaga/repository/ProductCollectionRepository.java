package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.ProductCollection;

public interface ProductCollectionRepository extends JpaRepository<ProductCollection, Long> {

    Optional<ProductCollection> findBySlug(String slug);

    Optional<ProductCollection> findBySlugAndActiveTrue(String slug);

    boolean existsBySlug(String slug);

    boolean existsBySlugAndIdNot(String slug, Long id);

    List<ProductCollection> findAllByOrderBySortOrderAscIdAsc();

    List<ProductCollection> findByActiveTrueOrderBySortOrderAscIdAsc();
}
