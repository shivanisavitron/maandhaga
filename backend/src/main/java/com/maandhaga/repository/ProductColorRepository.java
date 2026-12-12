package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.ProductColor;

public interface ProductColorRepository extends JpaRepository<ProductColor, Long> {

    List<ProductColor> findAllByOrderByNameAsc();

    Optional<ProductColor> findByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);
}
