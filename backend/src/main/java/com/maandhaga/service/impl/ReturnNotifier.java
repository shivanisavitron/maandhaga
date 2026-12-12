package com.maandhaga.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.maandhaga.entity.Order;
import com.maandhaga.service.MailService;

/**
 * Return and refund e-mails, sent after the surrounding transaction COMMITTED (a rolled-back action never mails) and
 * never throwing into the caller (a mail problem must not undo a committed return or refund).
 */
@Component
public class ReturnNotifier {

    private static final Logger log = LoggerFactory.getLogger(ReturnNotifier.class);

    private final MailService mailService;

    public ReturnNotifier(MailService mailService) {
        this.mailService = mailService;
    }

    public void returnUpdated(Order order, String statusLabel, String note) {
        String email = order.getCustomerEmail();
        String name = order.getShipFullName();
        String number = order.getOrderNumber();
        afterCommit("return update " + number, () -> mailService.sendReturnUpdate(email, name, number, statusLabel, note));
    }

    public void refundUpdated(Order order, String statusLabel, String note) {
        String email = order.getCustomerEmail();
        String name = order.getShipFullName();
        String number = order.getOrderNumber();
        afterCommit("refund update " + number,
                () -> mailService.sendOrderStatusUpdate(email, name, number, statusLabel, note, null));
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
