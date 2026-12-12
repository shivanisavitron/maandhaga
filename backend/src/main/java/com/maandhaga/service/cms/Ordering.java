package com.maandhaga.service.cms;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.ToIntFunction;

import com.maandhaga.entity.BaseEntity;

/** Shared helpers for the sort_order columns of the CMS tables. */
final class Ordering {

    /** Gap between consecutive sort orders so single rows can later be slotted in between. */
    static final int STEP = 10;

    private Ordering() {
    }

    /** Sort order for a row appended after {@code existing}: highest + STEP, or STEP when empty. */
    static <T> int nextAfter(List<T> existing, ToIntFunction<T> sortOrder) {
        int max = 0;
        for (T t : existing) {
            max = Math.max(max, sortOrder.applyAsInt(t));
        }
        return max + STEP;
    }

    /**
     * Returns {@code scope} re-arranged to follow {@code ids}. The ids must be distinct and be exactly the ids of
     * {@code scope}; otherwise a field error on {@code ids} is raised.
     */
    static <T extends BaseEntity> List<T> arrange(List<T> scope, List<Long> ids) {
        Set<Long> unique = new HashSet<>(ids);
        if (unique.size() != ids.size()) {
            throw new CmsValidationException("ids", "Each id may appear only once");
        }
        Map<Long, T> byId = new LinkedHashMap<>();
        scope.forEach(t -> byId.put(t.getId(), t));
        if (!byId.keySet().equals(unique)) {
            throw new CmsValidationException("ids",
                    "The list must contain exactly the ids to be ordered (" + byId.size() + " expected)");
        }
        return ids.stream().map(byId::get).toList();
    }
}
