package com.maandhaga.entity.enums;

/** Stored as EnumType.STRING; names match the CHECK constraint in the migrations. */
public enum OrderStatus {
    PENDING_PAYMENT, PLACED, CONFIRMED, PROCESSING, SHIPPED, OUT_FOR_DELIVERY, DELIVERED, CANCELLED, RETURN_REQUESTED, RETURNED, REFUNDED, PAYMENT_FAILED, EXPIRED
}
