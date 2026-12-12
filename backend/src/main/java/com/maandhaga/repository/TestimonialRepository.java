package com.maandhaga.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.Testimonial;

public interface TestimonialRepository extends JpaRepository<Testimonial, Long> {

    List<Testimonial> findAllByOrderBySortOrderAscIdAsc();

    List<Testimonial> findByActiveTrueOrderBySortOrderAscIdAsc();
}
