package com.maandhaga.service;

import com.maandhaga.dto.request.CouponRequest;
import com.maandhaga.dto.response.AdminCouponDto;
import com.maandhaga.dto.response.PageResponse;

/**
 * Admin CRUD for coupons. Codes are normalised to upper case and unique (409 COUPON_CODE_EXISTS). Validation
 * beyond bean validation: PERCENT value 1..100 and FIXED value > 0 (400 INVALID_COUPON_VALUE), expiry after
 * start (400 INVALID_COUPON_DATES). A coupon that has been used cannot be deleted (409 COUPON_IN_USE): disable it.
 */
public interface AdminCouponService {

    /**
     * @param q       optional text matched against code and description (case-insensitive)
     * @param enabled optional filter on the enabled flag
     */
    PageResponse<AdminCouponDto> list(String q, Boolean enabled, int page, int size);

    AdminCouponDto get(long id);

    AdminCouponDto create(CouponRequest request);

    AdminCouponDto update(long id, CouponRequest request);

    AdminCouponDto setEnabled(long id, boolean enabled);

    void delete(long id);
}
