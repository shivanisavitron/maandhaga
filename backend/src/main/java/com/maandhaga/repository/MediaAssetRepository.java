package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.MediaAsset;

public interface MediaAssetRepository extends JpaRepository<MediaAsset, Long> {

    Page<MediaAsset> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

    Optional<MediaAsset> findByUrl(String url);

    Optional<MediaAsset> findByPublicId(String publicId);
}
