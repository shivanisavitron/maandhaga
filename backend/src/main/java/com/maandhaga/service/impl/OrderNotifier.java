package com.maandhaga.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.maandhaga.service.MailService;
import com.maandhaga.service.OrderMailData;

/**
 * Sends the order e-mails once the surrounding transaction has COMMITTED (so a rolled-back checkout never mails) and
 * never lets a mail problem reach the caller: an exception here would otherwise turn a committed order into a 500.
 */
@Component
public class OrderNotifier {

    private static final Logger log = LoggerFactory.getLogger(OrderNotifier.class);

    private final MailService mailService;

    public OrderNotifier(MailService mailService) {
        this.mailService = mailService;
    }

    public void orderPlaced(OrderMailData data) {
        afterCommit("order confirmation " + data.orderNumber(), () -> mailService.sendOrderConfirmation(data));
    }

    public void statusChanged(String email, String name, String orderNumber, String statusLabel, String note,
            String trackingUrl) {
        afterCommit("status update " + orderNumber, () ->
                mailService.sendOrderStatusUpdate(email, name, orderNumber, statusLabel, note, trackingUrl));
    }

    private void afterCommit(String what, Runnable action) {
        Runnable safe = () -> {
            try {
                action.run();
            } catch (RuntimeException e) {
                log.warn("E-mail '{}' failed and was ignored: {}", what, e.toString());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            try {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        safe.run();
                    }
                });
            } catch (RuntimeException e) {
                log.warn("Could not schedule e-mail '{}': {}", what, e.toString());
            }
        } else {
            safe.run();
        }
    }
}
