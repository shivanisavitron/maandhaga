package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.PaymentEvent;

public interface PaymentEventRepository extends JpaRepository<PaymentEvent, Long> {

    boolean existsByProviderEventId(String providerEventId);

    Optional<PaymentEvent> findByProviderEventId(String providerEventId);
}
