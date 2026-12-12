package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.maandhaga.service.MailService;
import com.maandhaga.service.OrderMailData;
import com.maandhaga.service.impl.OrderNotifier;

/** E-mail problems must never reach checkout (a committed order must not turn into an error response). */
class OrderNotifierTest {

    private final MailService mail = mock(MailService.class);
    private final OrderNotifier notifier = new OrderNotifier(mail);

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private static OrderMailData data() {
        return new OrderMailData("MD-20261118-12345", "Asha", "asha@example.test", List.of(),
                BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.TEN,
                "Cash on Delivery", null);
    }

    @Test
    void aFailingConfirmationMailIsSwallowedWithoutATransaction() {
        doThrow(new IllegalStateException("smtp down")).when(mail).sendOrderConfirmation(any());
        assertThatCode(() -> notifier.orderPlaced(data())).doesNotThrowAnyException();
        verify(mail).sendOrderConfirmation(any());
    }

    @Test
    void aFailingStatusMailIsSwallowed() {
        doThrow(new IllegalStateException("smtp down")).when(mail)
                .sendOrderStatusUpdate(anyString(), anyString(), anyString(), anyString(), any(), any());
        assertThatCode(() -> notifier.statusChanged("a@b.test", "A", "MD-1", "Shipped", null, null))
                .doesNotThrowAnyException();
    }

    @Test
    void withATransactionTheMailGoesOutOnlyAfterCommitAndFailuresStayInside() {
        TransactionSynchronizationManager.initSynchronization();
        doThrow(new IllegalStateException("smtp down")).when(mail).sendOrderConfirmation(any());

        notifier.orderPlaced(data());
        verify(mail, never()).sendOrderConfirmation(any()); // nothing before the commit

        List<TransactionSynchronization> syncs = TransactionSynchronizationManager.getSynchronizations();
        assertThatCode(() -> syncs.forEach(TransactionSynchronization::afterCommit)).doesNotThrowAnyException();
        verify(mail).sendOrderConfirmation(any());
    }

    @Test
    void aRolledBackTransactionSendsNothing() {
        TransactionSynchronizationManager.initSynchronization();
        notifier.statusChanged("a@b.test", "A", "MD-1", "Cancelled", "x", null);
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(mail, never()).sendOrderStatusUpdate(anyString(), anyString(), anyString(), anyString(), any(),
                isNull());
    }
}
