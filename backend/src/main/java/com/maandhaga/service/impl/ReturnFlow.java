package com.maandhaga.service.impl;

import static com.maandhaga.entity.enums.ReturnStatus.APPROVED;
import static com.maandhaga.entity.enums.ReturnStatus.CLOSED;
import static com.maandhaga.entity.enums.ReturnStatus.PICKED_UP;
import static com.maandhaga.entity.enums.ReturnStatus.RECEIVED;
import static com.maandhaga.entity.enums.ReturnStatus.REJECTED;
import static com.maandhaga.entity.enums.ReturnStatus.REQUESTED;

import java.time.Instant;
import java.time.ZoneId;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.service.ReturnAction;

/** The return state machine and the return-window rule in one place. Stateless. */
public final class ReturnFlow {

    public static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    /** Requests that still need work from the store (they keep the order in RETURN_REQUESTED). */
    public static final Set<ReturnStatus> OPEN = EnumSet.of(REQUESTED, APPROVED, PICKED_UP);

    /** Statuses in which the goods are back (a closed request was received first). */
    public static final Set<ReturnStatus> BACK_WITH_US = EnumSet.of(RECEIVED, CLOSED);

    private static final Map<ReturnAction, Set<ReturnStatus>> FROM = new EnumMap<>(ReturnAction.class);

    private static final Map<ReturnAction, ReturnStatus> TO = new EnumMap<>(ReturnAction.class);

    static {
        FROM.put(ReturnAction.APPROVE, EnumSet.of(REQUESTED));
        FROM.put(ReturnAction.REJECT, EnumSet.of(REQUESTED, APPROVED));
        FROM.put(ReturnAction.MARK_PICKED_UP, EnumSet.of(APPROVED));
        FROM.put(ReturnAction.MARK_RECEIVED, EnumSet.of(APPROVED, PICKED_UP));
        FROM.put(ReturnAction.CLOSE, EnumSet.of(RECEIVED));
        TO.put(ReturnAction.APPROVE, APPROVED);
        TO.put(ReturnAction.REJECT, REJECTED);
        TO.put(ReturnAction.MARK_PICKED_UP, PICKED_UP);
        TO.put(ReturnAction.MARK_RECEIVED, RECEIVED);
        TO.put(ReturnAction.CLOSE, CLOSED);
    }

    private ReturnFlow() {
    }

    public static boolean allowed(ReturnAction action, ReturnStatus from) {
        return FROM.get(action).contains(from);
    }

    public static ReturnStatus target(ReturnAction action) {
        return TO.get(action);
    }

    /** The actions an admin may apply to a request in {@code from}, in workflow order. */
    public static List<ReturnAction> allowedActions(ReturnStatus from) {
        return java.util.Arrays.stream(ReturnAction.values()).filter(a -> allowed(a, from)).toList();
    }

    /**
     * End of the return window: the end of the Asia/Kolkata calendar day that is {@code windowDays} days after the
     * delivery day, so "day 7" is still fine and "day 8" is too late (a delivery late in the evening is never
     * penalised by the hour of the day).
     */
    public static Instant windowEnd(Instant deliveredAt, int windowDays) {
        return deliveredAt.atZone(INDIA).toLocalDate().plusDays(Math.max(0, windowDays) + 1L)
                .atStartOfDay(INDIA).toInstant();
    }
}
