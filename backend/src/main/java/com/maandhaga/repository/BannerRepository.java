package com.maandhaga.repository;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Banner;
import com.maandhaga.entity.enums.BannerPlacement;

public interface BannerRepository extends JpaRepository<Banner, Long> {

    List<Banner> findAllByOrderByPlacementAscSortOrderAscIdAsc();

    List<Banner> findByPlacementOrderBySortOrderAscIdAsc(BannerPlacement placement);

    /** Banners to show right now: active and inside their optional start/end window. */
    @Query("select b from Banner b where b.active = true and b.placement = :placement "
            + "and (b.startsAt is null or b.startsAt <= :now) and (b.endsAt is null or b.endsAt >= :now) "
            + "order by b.sortOrder asc, b.id asc")
    List<Banner> findLive(@Param("placement") BannerPlacement placement, @Param("now") Instant now);
}
