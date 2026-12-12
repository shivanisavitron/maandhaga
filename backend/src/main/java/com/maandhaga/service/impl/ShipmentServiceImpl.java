package com.maandhaga.service.impl;

import java.time.Instant;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.Shipment;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.ShipmentStatus;
import com.maandhaga.repository.ShipmentRepository;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.ShipmentService;

@Service
public class ShipmentServiceImpl implements ShipmentService {

    private final ShipmentRepository shipmentRepository;
    private final OrderService orderService;

    public ShipmentServiceImpl(ShipmentRepository shipmentRepository, OrderService orderService) {
        this.shipmentRepository = shipmentRepository;
        this.orderService = orderService;
    }

    @Override
    @Transactional
    public Shipment ship(Order order, String courier, String trackingNumber, String trackingUrl, Long actorUserId) {
        String cleanCourier = courier.trim();
        String number = blankToNull(trackingNumber);
        String url = blankToNull(trackingUrl);
        String note = "Shipped via " + cleanCourier + (number == null ? "" : " (tracking " + number + ")");

        // the machine rejects every status but PROCESSING before anything is written
        Order shipped = orderService.transition(order, OrderStatus.SHIPPED, actorUserId, note, url);

        Shipment s = new Shipment();
        s.setOrder(shipped);
        s.setCourier(cleanCourier);
        s.setTrackingNumber(number);
        s.setTrackingUrl(url);
        s.setStatus(ShipmentStatus.SHIPPED);
        s.setShippedAt(shipped.getShippedAt() != null ? shipped.getShippedAt() : Instant.now());
        return shipmentRepository.saveAndFlush(s);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Shipment> latestFor(Long orderId) {
        return shipmentRepository.findFirstByOrderIdOrderByIdDesc(orderId);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
