package com.maandhaga.entity.enums;

/** Stored as EnumType.STRING; names match the CHECK constraint in the migrations. */
public enum PaymentStatus {
    CREATED, COD_PENDING, COD_COLLECTED, CAPTURED, FAILED, REFUND_PENDING, REFUNDED, PARTIALLY_REFUNDED
}
