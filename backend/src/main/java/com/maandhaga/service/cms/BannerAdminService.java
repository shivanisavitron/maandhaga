package com.maandhaga.service.cms;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.BannerReorderRequest;
import com.maandhaga.dto.request.cms.BannerRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.BannerDto;
import com.maandhaga.entity.Banner;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.TextPosition;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.BannerRepository;

/** CRUD and reorder of banners (HERO, FESTIVE, PROMO). */
@Service
@Transactional(readOnly = true)
public class BannerAdminService {

    private final BannerRepository repository;
    private final SiteConfigService siteConfig;

    public BannerAdminService(BannerRepository repository, SiteConfigService siteConfig) {
        this.repository = repository;
        this.siteConfig = siteConfig;
    }

    /** All banners ordered by placement then sort order; {@code placement} filters when not null. */
    public List<BannerDto> list(BannerPlacement placement) {
        Instant now = Instant.now();
        List<Banner> banners = placement == null ? repository.findAllByOrderByPlacementAscSortOrderAscIdAsc()
                : repository.findByPlacementOrderBySortOrderAscIdAsc(placement);
        return banners.stream().map(b -> BannerDto.from(b, now)).toList();
    }

    public BannerDto get(Long id) {
        return BannerDto.from(find(id), Instant.now());
    }

    @Transactional
    public BannerDto create(BannerRequest request) {
        validateSchedule(request);
        Banner b = new Banner();
        apply(b, request);
        b.setSortOrder(request.sortOrder() != null ? request.sortOrder() : nextOrder(request.placement()));
        b = repository.save(b);
        siteConfig.evict();
        return BannerDto.from(b, Instant.now());
    }

    @Transactional
    public BannerDto update(Long id, BannerRequest request) {
        validateSchedule(request);
        Banner b = find(id);
        BannerPlacement before = b.getPlacement();
        apply(b, request);
        if (request.sortOrder() != null) {
            b.setSortOrder(request.sortOrder());
        } else if (before != request.placement()) {
            b.setSortOrder(nextOrder(request.placement()));
        }
        b = repository.save(b);
        siteConfig.evict();
        return BannerDto.from(b, Instant.now());
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(find(id));
        siteConfig.evict();
    }

    /** Sets the order of one placement: {@code ids} must be exactly that placement's banners. */
    @Transactional
    public List<BannerDto> reorder(BannerReorderRequest request) {
        List<Banner> scope = repository.findByPlacementOrderBySortOrderAscIdAsc(request.placement());
        List<Banner> arranged = Ordering.arrange(scope, request.ids());
        for (int i = 0; i < arranged.size(); i++) {
            arranged.get(i).setSortOrder((i + 1) * Ordering.STEP);
        }
        repository.saveAll(arranged);
        siteConfig.evict();
        return list(request.placement());
    }

    private Banner find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Banner not found"));
    }

    private int nextOrder(BannerPlacement placement) {
        return Ordering.nextAfter(repository.findByPlacementOrderBySortOrderAscIdAsc(placement), Banner::getSortOrder);
    }

    private static void validateSchedule(BannerRequest r) {
        if (r.startsAt() != null && r.endsAt() != null && !r.endsAt().isAfter(r.startsAt())) {
            throw new CmsValidationException("endsAt", "End must be after the start");
        }
    }

    private static void apply(Banner b, BannerRequest r) {
        b.setPlacement(r.placement());
        b.setTitle(Texts.trimToNull(r.title()));
        b.setSubtitle(Texts.trimToNull(r.subtitle()));
        b.setCta1Label(Texts.trimToNull(r.cta1Label()));
        b.setCta1Url(Texts.trimToNull(r.cta1Url()));
        b.setCta2Label(Texts.trimToNull(r.cta2Label()));
        b.setCta2Url(Texts.trimToNull(r.cta2Url()));
        b.setImageUrl(r.imageUrl().trim());
        b.setMobileImageUrl(Texts.trimToNull(r.mobileImageUrl()));
        if (r.textPosition() != null) {
            b.setTextPosition(r.textPosition());
        } else if (b.getTextPosition() == null) {
            b.setTextPosition(TextPosition.LEFT);
        }
        if (r.active() != null) {
            b.setActive(r.active());
        }
        b.setStartsAt(r.startsAt());
        b.setEndsAt(r.endsAt());
    }
}
