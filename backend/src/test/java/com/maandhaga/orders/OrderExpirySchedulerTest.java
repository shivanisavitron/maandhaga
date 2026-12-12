package com.maandhaga.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Payment;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentProvider;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderStatusHistoryRepository;
import com.maandhaga.repository.PaymentRepository;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.OrderExpiryScheduler;
import com.maandhaga.support.TestAuth.TestUser;
import com.maandhaga.util.MoneyUtil;

/**
 * No ONLINE order can be created yet (online payments are off), so the unpaid orders are built directly: a
 * PENDING_PAYMENT order with its stock reserved, exactly what an online checkout would leave behind.
 */
class OrderExpirySchedulerTest extends AbstractOrderTest {

    @Autowired OrderExpiryScheduler scheduler;
    @Autowired InventoryService inventoryService;
    @Autowired OrderItemRepository itemRepository;
    @Autowired PaymentRepository paymentRepository;
    @Autowired OrderStatusHistoryRepository historyRepository;
    @Autowired PlatformTransactionManager txManager;

    private Order unpaidOrder(TestUser user, ProductVariant variant, int qty, OrderStatus status, Instant placedAt) {
        return new TransactionTemplate(txManager).execute(s -> {
            Order o = new Order();
            o.setOrderNumber("MD-E" + random().toUpperCase());
            o.setUser(userRepository.getReferenceById(user.id()));
            o.setStatus(status);
            o.setPaymentMethod(PaymentMethod.ONLINE);
            o.setPaymentStatus(PaymentStatus.CREATED);
            o.setSubtotal(MoneyUtil.of(1000));
            o.setTotalAmount(MoneyUtil.of(1000));
            o.setShipFullName("Test Buyer");
            o.setShipPhone("9876543210");
            o.setShipLine1("1 Test Street");
            o.setShipCity("Chennai");
            o.setShipState("Tamil Nadu");
            o.setShipPincode("600001");
            o.setCustomerEmail(user.email());
            o.setPlacedAt(placedAt);
            o = orderRepository.saveAndFlush(o);

            OrderItem i = new OrderItem();
            i.setOrder(o);
            i.setVariant(variant);
            i.setProduct(variant.getProduct());
            i.setProductName("Test item");
            i.setSku(variant.getSku());
            i.setUnitPrice(MoneyUtil.of(1000));
            i.setMrp(MoneyUtil.of(1500));
            i.setQuantity(qty);
            i.setLineTotal(MoneyUtil.of(1000L * qty));
            itemRepository.saveAndFlush(i);

            Payment p = new Payment();
            p.setOrder(o);
            p.setProvider(PaymentProvider.RAZORPAY);
            p.setAmount(MoneyUtil.of(1000));
            p.setStatus(PaymentStatus.CREATED);
            paymentRepository.saveAndFlush(p);

            if (status == OrderStatus.PENDING_PAYMENT) {
                inventoryService.reserve(Map.of(variant.getId(), qty), o.getOrderNumber());
            }
            return o;
        });
    }

    @Test
    void expiresOldUnpaidOrdersAndReleasesTheirReservedStock() {
        ProductVariant variant = newVariant(10);
        TestUser user = newCustomer();
        Order stale = unpaidOrder(user, variant, 3, OrderStatus.PENDING_PAYMENT, Instant.now().minus(20, ChronoUnit.MINUTES));
        Order fresh = unpaidOrder(user, variant, 2, OrderStatus.PENDING_PAYMENT, Instant.now().minus(2, ChronoUnit.MINUTES));
        assertThat(reserved(variant.getId())).isEqualTo(5);

        // the real @Scheduled bean may have expired the stale order first, so only the resulting state is asserted
        scheduler.expireStale();

        assertThat(orderRepository.findById(stale.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(orderRepository.findById(fresh.getId()).orElseThrow().getStatus())
                .isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(reserved(variant.getId())).isEqualTo(2);   // only the fresh order still holds stock
        assertThat(onHand(variant.getId())).isEqualTo(10);    // nothing was sold
        assertThat(paymentRepository.findFirstByOrderIdOrderByIdDesc(stale.getId())).hasValueSatisfying(p ->
                assertThat(p.getStatus()).isEqualTo(PaymentStatus.FAILED));
        assertThat(historyRepository.findByOrderIdOrderByCreatedAtAscIdAsc(stale.getId()))
                .anySatisfy(h -> assertThat(h.getToStatus()).isEqualTo(OrderStatus.EXPIRED));

        // a second run finds nothing more to do for the same order
        scheduler.expireStale();
        assertThat(reserved(variant.getId())).isEqualTo(2);
    }

    @Test
    void placedOrdersAreNeverExpired() {
        ProductVariant variant = newVariant(10);
        TestUser user = newCustomer();
        Order placed = unpaidOrder(user, variant, 1, OrderStatus.PLACED, Instant.now().minus(3, ChronoUnit.DAYS));
        scheduler.expireStale();
        assertThat(orderRepository.findById(placed.getId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.PLACED);
    }

    @Test
    void theScheduledRunIsASafeNoOpWithNothingToExpire() {
        scheduler.scheduledRun(); // must not throw
        assertThat(scheduler.expireStale(Instant.now().minus(365, ChronoUnit.DAYS))).isZero();
    }
}
