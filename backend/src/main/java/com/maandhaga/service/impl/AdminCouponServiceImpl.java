package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.time.Instant;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.CouponRequest;
import com.maandhaga.dto.response.AdminCouponDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.CouponUsageRepository;
import com.maandhaga.service.AdminCouponService;
import com.maandhaga.service.CouponService;
import com.maandhaga.util.MoneyUtil;

@Service
@Transactional
public class AdminCouponServiceImpl implements AdminCouponService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Sort NEWEST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    private final CouponRepository couponRepository;
    private final CouponUsageRepository usageRepository;

    public AdminCouponServiceImpl(CouponRepository couponRepository, CouponUsageRepository usageRepository) {
        this.couponRepository = couponRepository;
        this.usageRepository = usageRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminCouponDto> list(String q, Boolean enabled, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, MAX_PAGE_SIZE)), NEWEST);
        String text = q == null ? "" : q.trim();
        Page<Coupon> result;
        if (text.isEmpty()) {
            result = enabled == null ? couponRepository.findAll(pageable)
                    : couponRepository.findByActive(enabled, pageable);
        } else if (enabled == null) {
            result = couponRepository.findByCodeContainingIgnoreCaseOrDescriptionContainingIgnoreCase(text, text,
                    pageable);
        } else {
            result = couponRepository.searchByActive("%" + text.toLowerCase() + "%", enabled, pageable);
        }
        return PageResponse.of(result, AdminCouponServiceImpl::toDto);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminCouponDto get(long id) {
        return toDto(find(id));
    }

    @Override
    public AdminCouponDto create(CouponRequest request) {
        String code = CouponService.normalizeCode(request.code());
        if (couponRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("COUPON_CODE_EXISTS", "A coupon with this code already exists");
        }
        Coupon coupon = new Coupon();
        apply(coupon, request, code);
        coupon.setActive(request.enabled() == null || request.enabled());
        return toDto(couponRepository.saveAndFlush(coupon));
    }

    @Override
    public AdminCouponDto update(long id, CouponRequest request) {
        Coupon coupon = find(id);
        String code = CouponService.normalizeCode(request.code());
        if (couponRepository.existsByCodeIgnoreCaseAndIdNot(code, id)) {
            throw new ConflictException("COUPON_CODE_EXISTS", "A coupon with this code already exists");
        }
        apply(coupon, request, code);
        if (request.enabled() != null) {
            coupon.setActive(request.enabled());
        }
        return toDto(couponRepository.saveAndFlush(coupon));
    }

    @Override
    public AdminCouponDto setEnabled(long id, boolean enabled) {
        Coupon coupon = find(id);
        coupon.setActive(enabled);
        return toDto(couponRepository.saveAndFlush(coupon));
    }

    @Override
    public void delete(long id) {
        Coupon coupon = find(id);
        if (coupon.getUsedCount() > 0 || usageRepository.countByCouponId(id) > 0) {
            throw new ConflictException("COUPON_IN_USE",
                    "This coupon has been used and cannot be deleted. Disable it instead.");
        }
        couponRepository.delete(coupon);
        couponRepository.flush();
    }

    private Coupon find(long id) {
        return couponRepository.findById(id).orElseThrow(() -> new NotFoundException("COUPON_NOT_FOUND",
                "Coupon not found"));
    }

    private static void apply(Coupon coupon, CouponRequest r, String code) {
        BigDecimal value = MoneyUtil.of(r.value());
        if (r.type() == CouponType.PERCENT) {
            if (value.compareTo(BigDecimal.ONE) < 0 || value.compareTo(MoneyUtil.HUNDRED) > 0) {
                throw new BadRequestException("INVALID_COUPON_VALUE", "A percentage coupon must be between 1 and 100");
            }
        } else if (value.signum() <= 0) {
            throw new BadRequestException("INVALID_COUPON_VALUE", "A fixed coupon must be greater than 0");
        }
        if (r.startsAt() != null && r.expiresAt() != null && !r.expiresAt().isAfter(r.startsAt())) {
            throw new BadRequestException("INVALID_COUPON_DATES", "The expiry must be after the start");
        }
        coupon.setCode(code);
        coupon.setDescription(r.description() == null || r.description().isBlank() ? null : r.description().trim());
        coupon.setType(r.type());
        coupon.setDiscountValue(value);
        // A discount cap only makes sense for percentage coupons.
        coupon.setMaxDiscount(r.type() == CouponType.PERCENT && r.maxDiscount() != null
                ? MoneyUtil.of(r.maxDiscount()) : null);
        coupon.setMinOrderAmount(MoneyUtil.of(r.minOrderAmount()));
        coupon.setStartsAt(r.startsAt());
        coupon.setExpiresAt(r.expiresAt());
        coupon.setUsageLimit(r.usageLimit());
        coupon.setPerUserLimit(r.perUserLimit());
    }

    static AdminCouponDto toDto(Coupon c) {
        return new AdminCouponDto(c.getId(), c.getCode(), c.getDescription(), c.getType(),
                MoneyUtil.of(c.getDiscountValue()),
                c.getMaxDiscount() == null ? null : MoneyUtil.of(c.getMaxDiscount()),
                MoneyUtil.of(c.getMinOrderAmount()), c.getStartsAt(), c.getExpiresAt(), c.getUsageLimit(),
                c.getPerUserLimit(), c.getUsedCount(), c.isActive(), status(c), c.getCreatedAt(), c.getUpdatedAt());
    }

    static String status(Coupon c) {
        Instant now = Instant.now();
        if (!c.isActive()) {
            return "DISABLED";
        }
        if (c.getExpiresAt() != null && !c.getExpiresAt().isAfter(now)) {
            return "EXPIRED";
        }
        if (c.getStartsAt() != null && c.getStartsAt().isAfter(now)) {
            return "SCHEDULED";
        }
        if (c.getUsageLimit() != null && c.getUsedCount() >= c.getUsageLimit()) {
            return "EXHAUSTED";
        }
        return "ACTIVE";
    }
}
