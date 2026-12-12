package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.HomepageSection;

public interface HomepageSectionRepository extends JpaRepository<HomepageSection, Long> {

    Optional<HomepageSection> findBySectionKey(String sectionKey);

    List<HomepageSection> findAllByOrderBySortOrderAscIdAsc();

    List<HomepageSection> findByVisibleTrueOrderBySortOrderAscIdAsc();
}
