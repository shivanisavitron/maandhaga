package com.maandhaga.service;

/**
 * Transactional e-mails. Every method is asynchronous and NEVER throws into the calling request: failures are
 * caught and logged. When {@code maandhaga.mail.enabled=false} nothing is sent.
 */
public interface MailService {

    void sendWelcome(String email, String name);

    /** @param resetUrl the complete link (including the token) the customer should open */
    void sendPasswordReset(String email, String name, String resetUrl);

    void sendOrderConfirmation(OrderMailData order);

    /**
     * @param statusLabel human readable status such as "Shipped"
     * @param note        optional message from the store (may be null)
     * @param trackingUrl optional tracking link (may be null)
     */
    void sendOrderStatusUpdate(String email, String name, String orderNumber, String statusLabel,
            String note, String trackingUrl);

    /**
     * @param statusLabel human readable return status such as "Approved"
     * @param note        optional message from the store (may be null)
     */
    void sendReturnUpdate(String email, String name, String orderNumber, String statusLabel, String note);

    void sendNewsletterWelcome(String email);
}
