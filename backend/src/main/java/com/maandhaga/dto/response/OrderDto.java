package com.maandhaga.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.entity.enums.ShipmentStatus;

/** Full order as seen by its owner (also embedded in the admin detail). Null fields are omitted from the JSON. */
public record OrderDto(
        Long id,
        String orderNumber,
        OrderStatus status,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal shipping,
        BigDecimal codFee,
        BigDecimal taxIncluded,
        BigDecimal total,
        String couponCode,
        int itemCount,
        List<Item> items,
        Address shippingAddress,
        String customerEmail,
        String customerPhone,
        String customerNote,
        Instant placedAt,
        Instant confirmedAt,
        Instant shippedAt,
        Instant deliveredAt,
        Instant cancelledAt,
        String cancelReason,
        boolean canCancel,
        ShipmentInfo shipment) {

    public record Item(
            Long id,
            Long variantId,
            Long productId,
            String productName,
            String productSlug,
            String sku,
            String size,
            String color,
            String imageUrl,
            BigDecimal unitPrice,
            BigDecimal mrp,
            int quantity,
            BigDecimal lineTotal) {
    }

    /** The shipping address snapshot taken at checkout (does not follow later address edits). */
    public record Address(
            String fullName,
            String phone,
            String line1,
            String line2,
            String landmark,
            String city,
            String state,
            String pincode) {
    }

    public record ShipmentInfo(
            Long id,
            String courier,
            String trackingNumber,
            String trackingUrl,
            ShipmentStatus status,
            Instant shippedAt,
            Instant deliveredAt) {
    }
}
