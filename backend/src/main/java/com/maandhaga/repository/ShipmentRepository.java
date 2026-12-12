package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.Shipment;

public interface ShipmentRepository extends JpaRepository<Shipment, Long> {

    /** Newest first. */
    List<Shipment> findByOrderIdOrderByIdDesc(Long orderId);

    Optional<Shipment> findFirstByOrderIdOrderByIdDesc(Long orderId);
}
