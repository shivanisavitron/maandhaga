package com.maandhaga.service.impl;

import java.util.List;

import org.springframework.stereotype.Component;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

/**
 * The customer cancellation window: {@code cancellation.customerAllowedUntil} names the last status of the normal
 * flow PENDING_PAYMENT, PLACED, CONFIRMED, PROCESSING in which a customer may still cancel (default PROCESSING).
 * Admins are not bound by this (they may cancel any order the status machine lets go to CANCELLED, i.e. before SHIPPED).
 */
@Component
public class CancellationPolicy {

    private static final List<OrderStatus> FLOW = List.of(OrderStatus.PENDING_PAYMENT, OrderStatus.PLACED,
            OrderStatus.CONFIRMED, OrderStatus.PROCESSING);

    private final SiteSettingsService settings;

    public CancellationPolicy(SiteSettingsService settings) {
        this.settings = settings;
    }

    public boolean customerMayCancel(OrderStatus status) {
        int current = FLOW.indexOf(status);
        return current >= 0 && current <= FLOW.indexOf(allowedUntil());
    }

    private OrderStatus allowedUntil() {
        String raw = settings.getString(SiteSettingKeys.CANCELLATION_CUSTOMER_ALLOWED_UNTIL);
        try {
            OrderStatus s = OrderStatus.valueOf(raw == null ? "" : raw.trim().toUpperCase(java.util.Locale.ROOT));
            return FLOW.contains(s) ? s : OrderStatus.PROCESSING;
        } catch (IllegalArgumentException e) {
            return OrderStatus.PROCESSING;
        }
    }
}
