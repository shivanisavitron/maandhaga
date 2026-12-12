package com.maandhaga.service;

import java.util.Optional;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Shipment;

/** Shipments of orders (courier and tracking details). Admin-only operations, run in the caller's transaction. */
public interface ShipmentService {

    /**
     * Ships an order: moves it PROCESSING to SHIPPED through the status machine (any other status is
     * INVALID_STATUS_TRANSITION), creates the {@code shipments} row (status SHIPPED, shipped_at now) and e-mails the
     * customer the tracking link.
     *
     * @param trackingNumber optional
     * @param trackingUrl    optional http(s) link
     */
    Shipment ship(Order order, String courier, String trackingNumber, String trackingUrl, Long actorUserId);

    Optional<Shipment> latestFor(Long orderId);
}
