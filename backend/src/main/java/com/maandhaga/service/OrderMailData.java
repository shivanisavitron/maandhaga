package com.maandhaga.service;

import java.math.BigDecimal;
import java.util.List;

/**
 * Plain data for order e-mails, so the mail layer does not depend on entities. All amounts are INR.
 * {@code paymentMethod} is a display label such as "Cash on Delivery".
 */
public record OrderMailData(
        String orderNumber,
        String customerName,
        String customerEmail,
        List<Item> items,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal shipping,
        BigDecimal codFee,
        BigDecimal total,
        String paymentMethod,
        Address shippingAddress) {

    public OrderMailData {
        items = items == null ? List.of() : List.copyOf(items);
    }

    public record Item(String name, String sizeLabel, String colorName, int quantity,
            BigDecimal unitPrice, BigDecimal lineTotal) {
    }

    public record Address(String fullName, String phone, String line1, String line2, String landmark,
            String city, String state, String pincode) {
    }
}
