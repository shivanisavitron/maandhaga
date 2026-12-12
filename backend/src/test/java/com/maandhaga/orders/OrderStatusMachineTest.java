package com.maandhaga.orders;

import static com.maandhaga.entity.enums.OrderStatus.CANCELLED;
import static com.maandhaga.entity.enums.OrderStatus.CONFIRMED;
import static com.maandhaga.entity.enums.OrderStatus.DELIVERED;
import static com.maandhaga.entity.enums.OrderStatus.EXPIRED;
import static com.maandhaga.entity.enums.OrderStatus.OUT_FOR_DELIVERY;
import static com.maandhaga.entity.enums.OrderStatus.PAYMENT_FAILED;
import static com.maandhaga.entity.enums.OrderStatus.PENDING_PAYMENT;
import static com.maandhaga.entity.enums.OrderStatus.PLACED;
import static com.maandhaga.entity.enums.OrderStatus.PROCESSING;
import static com.maandhaga.entity.enums.OrderStatus.REFUNDED;
import static com.maandhaga.entity.enums.OrderStatus.RETURNED;
import static com.maandhaga.entity.enums.OrderStatus.RETURN_REQUESTED;
import static com.maandhaga.entity.enums.OrderStatus.SHIPPED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.service.OrderStatusMachine;

/** Every ordered pair of statuses (13 x 13) is checked against the transition table of PLAN section 7. */
class OrderStatusMachineTest {

    private final OrderStatusMachine machine = new OrderStatusMachine();

    private static Map<OrderStatus, Set<OrderStatus>> expected() {
        Map<OrderStatus, Set<OrderStatus>> m = new EnumMap<>(OrderStatus.class);
        m.put(PENDING_PAYMENT, EnumSet.of(PLACED, PAYMENT_FAILED, EXPIRED, CANCELLED));
        m.put(PLACED, EnumSet.of(CONFIRMED, CANCELLED));
        m.put(CONFIRMED, EnumSet.of(PROCESSING, CANCELLED));
        m.put(PROCESSING, EnumSet.of(SHIPPED, CANCELLED));
        m.put(SHIPPED, EnumSet.of(OUT_FOR_DELIVERY, DELIVERED));
        m.put(OUT_FOR_DELIVERY, EnumSet.of(DELIVERED));
        m.put(DELIVERED, EnumSet.of(RETURN_REQUESTED));
        m.put(RETURN_REQUESTED, EnumSet.of(RETURNED, DELIVERED));
        m.put(RETURNED, EnumSet.of(REFUNDED));
        for (OrderStatus s : OrderStatus.values()) {
            m.putIfAbsent(s, EnumSet.noneOf(OrderStatus.class));
        }
        return m;
    }

    @Test
    void everyOrderedPairIsLegalExactlyWhenListed() {
        Map<OrderStatus, Set<OrderStatus>> expected = expected();
        int legal = 0;
        int illegal = 0;
        for (OrderStatus from : OrderStatus.values()) {
            for (OrderStatus to : OrderStatus.values()) {
                boolean shouldBeLegal = expected.get(from).contains(to);
                assertThat(machine.canTransition(from, to))
                        .as("%s -> %s", from, to).isEqualTo(shouldBeLegal);
                if (shouldBeLegal) {
                    machine.assertTransition(from, to); // must not throw
                    legal++;
                } else {
                    assertThatThrownBy(() -> machine.assertTransition(from, to))
                            .as("%s -> %s", from, to)
                            .isInstanceOfSatisfying(BusinessRuleException.class, e -> {
                                assertThat(e.getCode()).isEqualTo("INVALID_STATUS_TRANSITION");
                                assertThat(e.getStatus().value()).isEqualTo(422);
                            });
                    illegal++;
                }
            }
        }
        assertThat(legal).isEqualTo(17);          // 4 + 2 + 2 + 2 + 2 + 1 + 1 + 2 + 1
        assertThat(legal + illegal).isEqualTo(13 * 13);
    }

    @Test
    void aStatusNeverMovesToItself() {
        for (OrderStatus s : OrderStatus.values()) {
            assertThat(machine.canTransition(s, s)).as(s.name()).isFalse();
        }
    }

    @Test
    void terminalStatusesHaveNoWayOut() {
        for (OrderStatus s : List.of(CANCELLED, REFUNDED, PAYMENT_FAILED, EXPIRED)) {
            assertThat(machine.isTerminal(s)).as(s.name()).isTrue();
            assertThat(machine.allowedFrom(s)).isEmpty();
        }
        assertThat(machine.isTerminal(PLACED)).isFalse();
    }

    @Test
    void nothingCanBeCancelledOnceItShipped() {
        for (OrderStatus s : List.of(SHIPPED, OUT_FOR_DELIVERY, DELIVERED, RETURN_REQUESTED, RETURNED, REFUNDED)) {
            assertThat(machine.canTransition(s, CANCELLED)).as(s.name()).isFalse();
        }
        for (OrderStatus s : List.of(PENDING_PAYMENT, PLACED, CONFIRMED, PROCESSING)) {
            assertThat(machine.canTransition(s, CANCELLED)).as(s.name()).isTrue();
        }
    }

    @Test
    void nullStatusesAreRejected() {
        assertThat(machine.canTransition(null, PLACED)).isFalse();
        assertThat(machine.canTransition(PLACED, null)).isFalse();
        assertThatThrownBy(() -> machine.assertTransition(null, PLACED)).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void allowedFromIsReadOnly() {
        Set<OrderStatus> next = machine.allowedFrom(PLACED);
        assertThat(next).containsExactlyInAnyOrder(CONFIRMED, CANCELLED);
        assertThatThrownBy(() -> next.add(DELIVERED)).isInstanceOf(UnsupportedOperationException.class);
    }
}
