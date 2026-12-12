package com.maandhaga.service.adminops;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.adminops.DashboardSummaryDto;
import com.maandhaga.dto.response.adminops.RecentOrderDto;
import com.maandhaga.dto.response.adminops.SalesPointDto;
import com.maandhaga.dto.response.adminops.SalesSeriesDto;
import com.maandhaga.dto.response.adminops.TopProductDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.ReviewStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.repository.AdminOpsStatsRepository;
import com.maandhaga.repository.AdminOpsStatsRepository.SalesTotals;
import com.maandhaga.repository.AdminOpsStatsRepository.SeriesRow;
import com.maandhaga.repository.NewsletterSubscriberRepository;
import com.maandhaga.repository.ReviewRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

/**
 * Admin dashboard figures. One revenue definition is used everywhere (summary, series, top products, customer
 * lifetime value): the total of orders whose status is in {@link #REVENUE_STATUSES}. Day and month boundaries are
 * Indian calendar boundaries (Asia/Kolkata), never the JVM's UTC date.
 */
@Service
public class DashboardService {

    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    /**
     * Statuses whose order totals count as revenue: PLACED up to DELIVERED. Excluded: PENDING_PAYMENT, PAYMENT_FAILED,
     * EXPIRED (never paid for), CANCELLED, RETURN_REQUESTED, RETURNED, REFUNDED (money is, or is about to be, given back).
     */
    public static final Set<OrderStatus> REVENUE_STATUSES = java.util.Collections.unmodifiableSet(EnumSet.of(
            OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED,
            OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED));

    /** Orders still waiting to be shipped. */
    public static final Set<OrderStatus> PENDING_STATUSES = java.util.Collections.unmodifiableSet(
            EnumSet.of(OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PROCESSING));

    private static final List<String> REVENUE_STATUS_NAMES = REVENUE_STATUSES.stream().map(Enum::name).toList();
    private static final int TOP_PRODUCTS = 5;
    private static final int MAX_RECENT = 50;

    private final AdminOpsStatsRepository stats;
    private final UserRepository users;
    private final ReviewRepository reviews;
    private final NewsletterSubscriberRepository newsletter;
    private final SiteSettingsService settings;
    private final Clock clock;

    @Autowired
    public DashboardService(AdminOpsStatsRepository stats, UserRepository users, ReviewRepository reviews,
            NewsletterSubscriberRepository newsletter, SiteSettingsService settings) {
        this(stats, users, reviews, newsletter, settings, Clock.system(IST));
    }

    DashboardService(AdminOpsStatsRepository stats, UserRepository users, ReviewRepository reviews,
            NewsletterSubscriberRepository newsletter, SiteSettingsService settings, Clock clock) {
        this.stats = stats;
        this.users = users;
        this.reviews = reviews;
        this.newsletter = newsletter;
        this.settings = settings;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public DashboardSummaryDto summary() {
        Instant now = clock.instant();
        LocalDate today = LocalDate.now(clock.withZone(IST));
        Instant dayStart = today.atStartOfDay(IST).toInstant();
        Instant dayEnd = today.plusDays(1).atStartOfDay(IST).toInstant();
        LocalDate firstOfMonth = today.withDayOfMonth(1);
        Instant monthStart = firstOfMonth.atStartOfDay(IST).toInstant();
        Instant monthEnd = firstOfMonth.plusMonths(1).atStartOfDay(IST).toInstant();

        Map<OrderStatus, Long> byStatus = new EnumMap<>(OrderStatus.class);
        for (OrderStatus s : OrderStatus.values()) {
            byStatus.put(s, 0L);
        }
        stats.statusCounts().forEach(r -> byStatus.put(r.getStatus(), r.getTotal() == null ? 0L : r.getTotal()));
        long totalOrders = byStatus.values().stream().mapToLong(Long::longValue).sum();
        long pending = PENDING_STATUSES.stream().mapToLong(byStatus::get).sum();
        long completed = byStatus.get(OrderStatus.DELIVERED);

        SalesTotals all = stats.totals(REVENUE_STATUSES);
        SalesTotals todayTotals = stats.totalsBetween(dayStart, dayEnd, REVENUE_STATUSES);
        SalesTotals month = stats.totalsBetween(monthStart, monthEnd, REVENUE_STATUSES);

        int threshold = settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD);
        Map<String, Long> statusMap = new java.util.LinkedHashMap<>();
        byStatus.forEach((k, v) -> statusMap.put(k.name(), v));

        return new DashboardSummaryDto(
                revenue(all), revenue(todayTotals), revenue(month),
                totalOrders, count(todayTotals), count(month), pending, completed,
                users.count(CustomerSpecifications.customers(null, null, null)),
                users.count(CustomerSpecifications.customers(null, null, null)
                        .and(CustomerSpecifications.createdBetween(monthStart, monthEnd))),
                stats.countLowStockProducts(threshold), stats.countLowStockVariants(threshold), threshold,
                reviews.countByStatus(ReviewStatus.PENDING), newsletter.countByStatus(NewsletterStatus.SUBSCRIBED),
                statusMap, IST.getId(), now);
    }

    @Transactional(readOnly = true)
    public SalesSeriesDto sales(String rangeParam) {
        String range = rangeParam == null || rangeParam.isBlank() ? "7d" : rangeParam.trim().toLowerCase(Locale.ROOT);
        LocalDate today = LocalDate.now(clock.withZone(IST));
        List<String> keys = new ArrayList<>();
        boolean monthly = false;
        LocalDate firstDay;
        LocalDate endExclusive;
        switch (range) {
            case "7d", "30d" -> {
                int days = range.equals("7d") ? 7 : 30;
                firstDay = today.minusDays(days - 1L);
                endExclusive = today.plusDays(1);
                for (LocalDate d = firstDay; d.isBefore(endExclusive); d = d.plusDays(1)) {
                    keys.add(d.toString());
                }
            }
            case "12m" -> {
                monthly = true;
                YearMonth current = YearMonth.from(today);
                YearMonth first = current.minusMonths(11);
                firstDay = first.atDay(1);
                endExclusive = current.plusMonths(1).atDay(1);
                for (YearMonth m = first; !m.isAfter(current); m = m.plusMonths(1)) {
                    keys.add(m.toString());
                }
            }
            default -> throw new BadRequestException("INVALID_RANGE", "range must be one of 7d, 30d, 12m");
        }
        Instant from = firstDay.atStartOfDay(IST).toInstant();
        Instant to = endExclusive.atStartOfDay(IST).toInstant();

        List<SeriesRow> rows = monthly
                ? stats.monthlySeries(from, to, REVENUE_STATUS_NAMES)
                : stats.dailySeries(from, to, REVENUE_STATUS_NAMES);
        Map<String, SeriesRow> byPeriod = new HashMap<>();
        rows.forEach(r -> byPeriod.put(r.getPeriod(), r));

        List<SalesPointDto> points = new ArrayList<>(keys.size());
        BigDecimal totalRevenue = MoneyUtil.ZERO;
        long totalOrders = 0;
        for (String key : keys) {
            SeriesRow r = byPeriod.get(key);
            BigDecimal rev = r == null ? MoneyUtil.ZERO : MoneyUtil.of(r.getRevenue());
            long cnt = r == null || r.getCnt() == null ? 0 : r.getCnt();
            points.add(new SalesPointDto(key, rev, cnt));
            totalRevenue = totalRevenue.add(rev);
            totalOrders += cnt;
        }
        List<TopProductDto> top = stats.topProducts(from, to, REVENUE_STATUSES, PageRequest.of(0, TOP_PRODUCTS))
                .stream()
                .map(t -> new TopProductDto(t.getProductId(), t.getName(), t.getSlug(), t.getImageUrl(),
                        t.getUnits() == null ? 0 : t.getUnits(), MoneyUtil.of(t.getRevenue())))
                .toList();
        return new SalesSeriesDto(range, monthly ? "MONTH" : "DAY", keys.get(0), keys.get(keys.size() - 1),
                IST.getId(), points, totalRevenue, totalOrders, top);
    }

    @Transactional(readOnly = true)
    public List<RecentOrderDto> recentOrders(Integer limit) {
        int n = limit == null ? 10 : Math.max(1, Math.min(limit, MAX_RECENT));
        return stats.recent(PageRequest.of(0, n)).stream().map(DashboardService::toRecent).toList();
    }

    private static RecentOrderDto toRecent(Order o) {
        return new RecentOrderDto(o.getId(), o.getOrderNumber(), o.getUser().getName(), o.getCustomerEmail(),
                o.getStatus(), o.getPaymentMethod(), o.getPaymentStatus(), MoneyUtil.of(o.getTotalAmount()),
                o.getPlacedAt());
    }

    private static BigDecimal revenue(SalesTotals t) {
        return t == null ? MoneyUtil.ZERO : MoneyUtil.of(t.getRevenue());
    }

    private static long count(SalesTotals t) {
        return t == null || t.getOrderCount() == null ? 0 : t.getOrderCount();
    }
}
