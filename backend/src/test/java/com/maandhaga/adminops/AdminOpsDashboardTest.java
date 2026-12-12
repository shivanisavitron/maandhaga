package com.maandhaga.adminops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.support.TestAuth;

/** Dashboard aggregates over seeded data; the DB is shared, so every assertion is on a delta. */
class AdminOpsDashboardTest extends AbstractAdminOpsTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private JsonNode summary() throws Exception {
        return data(mvc.perform(asAdmin(get("/api/v1/admin/dashboard/summary")))
                .andExpect(status().isOk()).andReturn());
    }

    private JsonNode sales(String range) throws Exception {
        return data(mvc.perform(asAdmin(get("/api/v1/admin/dashboard/sales")).param("range", range))
                .andExpect(status().isOk()).andReturn());
    }

    private static JsonNode point(JsonNode series, String period) {
        for (JsonNode p : series.get("points")) {
            if (p.get("period").asText().equals(period)) {
                return p;
            }
        }
        throw new AssertionError("no bucket " + period);
    }

    @Test
    void summaryCountsOnlyRevenueStatusesAsRevenueAndEveryOrderAsTotal() throws Exception {
        JsonNode before = summary();
        TestAuth.TestUser buyer = testAuth.newCustomer();
        User u = user(buyer);
        Instant now = Instant.now();

        newOrder(u, OrderStatus.PLACED, "1000.00", now);
        newOrder(u, OrderStatus.CONFIRMED, "100.25", now);
        newOrder(u, OrderStatus.PROCESSING, "10.00", now);
        newOrder(u, OrderStatus.SHIPPED, "2000.00", now);
        newOrder(u, OrderStatus.OUT_FOR_DELIVERY, "20.00", now);
        newOrder(u, OrderStatus.DELIVERED, "500.50", now);
        // none of these is revenue
        newOrder(u, OrderStatus.CANCELLED, "700.00", now);
        newOrder(u, OrderStatus.RETURNED, "200.00", now);
        newOrder(u, OrderStatus.REFUNDED, "300.00", now);
        newOrder(u, OrderStatus.RETURN_REQUESTED, "400.00", now);
        newOrder(u, OrderStatus.PENDING_PAYMENT, "50.00", now);
        newOrder(u, OrderStatus.PAYMENT_FAILED, "60.00", now);
        newOrder(u, OrderStatus.EXPIRED, "70.00", now);

        JsonNode after = summary();
        BigDecimal revenue = new BigDecimal("1000.00").add(new BigDecimal("100.25")).add(new BigDecimal("10.00"))
                .add(new BigDecimal("2000.00")).add(new BigDecimal("20.00")).add(new BigDecimal("500.50"));

        assertThat(money(after.get("totalRevenue")).subtract(money(before.get("totalRevenue")))).isEqualByComparingTo(revenue);
        assertThat(money(after.get("todayRevenue")).subtract(money(before.get("todayRevenue")))).isEqualByComparingTo(revenue);
        assertThat(money(after.get("monthRevenue")).subtract(money(before.get("monthRevenue")))).isEqualByComparingTo(revenue);
        assertThat(after.get("totalOrders").asLong() - before.get("totalOrders").asLong()).isEqualTo(13);
        assertThat(after.get("todayOrders").asLong() - before.get("todayOrders").asLong()).isEqualTo(6);
        assertThat(after.get("monthOrders").asLong() - before.get("monthOrders").asLong()).isEqualTo(6);
        // PLACED + CONFIRMED + PROCESSING
        assertThat(after.get("pendingOrders").asLong() - before.get("pendingOrders").asLong()).isEqualTo(3);
        assertThat(after.get("completedOrders").asLong() - before.get("completedOrders").asLong()).isEqualTo(1);
        assertThat(after.get("totalCustomers").asLong() - before.get("totalCustomers").asLong()).isEqualTo(1);
        assertThat(after.get("newCustomersThisMonth").asLong() - before.get("newCustomersThisMonth").asLong())
                .isEqualTo(1);
        assertThat(after.get("ordersByStatus").get("CANCELLED").asLong()
                - before.get("ordersByStatus").get("CANCELLED").asLong()).isEqualTo(1);
        assertThat(after.get("timeZone").asText()).isEqualTo("Asia/Kolkata");
    }

    @Test
    void staffAccountsAreNotCountedAsCustomers() throws Exception {
        JsonNode before = summary();
        testAuth.newAdmin();
        testAuth.newSuperAdmin();
        assertThat(summary().get("totalCustomers").asLong()).isEqualTo(before.get("totalCustomers").asLong());
    }

    @Test
    void orderPlacedShortlyAfterIndianMidnightYesterdayLandsInYesterdaysBucketNotTheUtcDate() throws Exception {
        LocalDate yesterdayIst = LocalDate.now(IST).minusDays(1);
        JsonNode beforeSales = sales("7d");
        JsonNode beforeSummary = summary();
        Instant placed = yesterdayIst.atStartOfDay(IST).toInstant().plus(30, ChronoUnit.MINUTES);
        // sanity of the scenario: the UTC calendar date of this instant is the day before the Indian date
        assertThat(placed.atZone(ZoneId.of("UTC")).toLocalDate()).isEqualTo(yesterdayIst.minusDays(1));

        newOrder(user(testAuth.newCustomer()), OrderStatus.PLACED, "777.00", placed);

        JsonNode afterSales = sales("7d");
        assertThat(money(point(afterSales, yesterdayIst.toString()).get("revenue"))
                .subtract(money(point(beforeSales, yesterdayIst.toString()).get("revenue"))))
                .isEqualByComparingTo("777.00");
        assertThat(point(afterSales, yesterdayIst.toString()).get("orders").asLong()
                - point(beforeSales, yesterdayIst.toString()).get("orders").asLong()).isEqualTo(1);
        assertThat(money(point(afterSales, yesterdayIst.minusDays(1).toString()).get("revenue")))
                .isEqualByComparingTo(point(beforeSales, yesterdayIst.minusDays(1).toString()).get("revenue").asText());
        // not today's revenue
        assertThat(money(summary().get("todayRevenue"))).isEqualByComparingTo(money(beforeSummary.get("todayRevenue")));
    }

    @Test
    void salesSeriesIsZeroFilledAndSumsToItsTotals() throws Exception {
        JsonNode s7 = sales("7d");
        assertThat(s7.get("granularity").asText()).isEqualTo("DAY");
        assertThat(s7.get("points")).hasSize(7);
        assertThat(s7.get("points").get(6).get("period").asText()).isEqualTo(LocalDate.now(IST).toString());
        assertThat(s7.get("points").get(0).get("period").asText()).isEqualTo(LocalDate.now(IST).minusDays(6).toString());
        assertThat(s7.get("from").asText()).isEqualTo(LocalDate.now(IST).minusDays(6).toString());

        JsonNode s30 = sales("30d");
        assertThat(s30.get("points")).hasSize(30);

        JsonNode s12 = sales("12m");
        assertThat(s12.get("granularity").asText()).isEqualTo("MONTH");
        assertThat(s12.get("points")).hasSize(12);
        assertThat(s12.get("points").get(11).get("period").asText()).isEqualTo(YearMonth.now(IST).toString());
        assertThat(s12.get("points").get(0).get("period").asText()).isEqualTo(YearMonth.now(IST).minusMonths(11).toString());

        for (JsonNode series : new JsonNode[] {s7, s30, s12}) {
            BigDecimal sum = BigDecimal.ZERO;
            long orders = 0;
            for (JsonNode p : series.get("points")) {
                sum = sum.add(money(p.get("revenue")));
                orders += p.get("orders").asLong();
            }
            assertThat(money(series.get("totalRevenue"))).isEqualByComparingTo(sum);
            assertThat(series.get("totalOrders").asLong()).isEqualTo(orders);
        }
    }

    @Test
    void salesSeriesPlacesOrdersInTheirDayAndIgnoresNonRevenueStatuses() throws Exception {
        LocalDate today = LocalDate.now(IST);
        LocalDate threeDaysAgo = today.minusDays(3);
        JsonNode before = sales("7d");
        JsonNode before12 = sales("12m");
        User u = user(testAuth.newCustomer());
        Instant noonThen = threeDaysAgo.atTime(12, 0).atZone(IST).toInstant();

        newOrder(u, OrderStatus.DELIVERED, "250.00", noonThen);
        newOrder(u, OrderStatus.PLACED, "50.50", noonThen);
        newOrder(u, OrderStatus.CANCELLED, "9999.00", noonThen);
        newOrder(u, OrderStatus.PENDING_PAYMENT, "8888.00", noonThen);
        newOrder(u, OrderStatus.REFUNDED, "7777.00", noonThen);

        JsonNode after = sales("7d");
        String key = threeDaysAgo.toString();
        assertThat(money(point(after, key).get("revenue")).subtract(money(point(before, key).get("revenue"))))
                .isEqualByComparingTo("300.50");
        assertThat(point(after, key).get("orders").asLong() - point(before, key).get("orders").asLong()).isEqualTo(2);

        JsonNode after12 = sales("12m");
        String month = YearMonth.from(threeDaysAgo).toString();
        assertThat(money(point(after12, month).get("revenue")).subtract(money(point(before12, month).get("revenue"))))
                .isEqualByComparingTo("300.50");
    }

    @Test
    void topProductsRankByUnitsAndOnlyCountRevenueOrders() throws Exception {
        User u = user(testAuth.newCustomer());
        Product best = newProduct("Ops Best");
        Product cancelledOnly = newProduct("Ops Cancelled");
        ProductVariant bestVariant = newVariant(best, "M", "Red", 10, null);
        ProductVariant cancelledVariant = newVariant(cancelledOnly, "M", "Red", 10, null);

        Order good = newOrder(u, OrderStatus.DELIVERED, "100.00", Instant.now());
        newLine(good, bestVariant, 1_000_000, "123.45");
        Order bad = newOrder(u, OrderStatus.CANCELLED, "100.00", Instant.now());
        newLine(bad, cancelledVariant, 2_000_000, "999.00");

        JsonNode top = sales("7d").get("topProducts");
        assertThat(top.size()).isBetween(1, 5);
        assertThat(top.get(0).get("productId").asLong()).isEqualTo(best.getId());
        assertThat(top.get(0).get("name").asText()).isEqualTo(best.getName());
        assertThat(top.get(0).get("slug").asText()).isEqualTo(best.getSlug());
        assertThat(top.get(0).get("unitsSold").asLong()).isEqualTo(1_000_000);
        assertThat(money(top.get(0).get("revenue"))).isEqualByComparingTo("123.45");
        for (JsonNode t : top) {
            assertThat(t.get("productId").asLong()).isNotEqualTo(cancelledOnly.getId());
        }
    }

    @Test
    void lowStockCountsVariantsAndProductsWithPerRowOverride() throws Exception {
        JsonNode before = summary();
        int threshold = before.get("lowStockThreshold").asInt();
        assertThat(threshold).isEqualTo(5); // seeded default setting

        Product p = newProduct("Ops Low");
        newVariant(p, "M", "Red", threshold, null);          // at the default threshold: low
        newVariant(p, "L", "Red", 50, 60);                    // own override 60: low
        newVariant(p, "S", "Red", threshold + 1, null);       // above the default: not low
        newVariant(p, "XL", "Red", 100, 99);                  // own override below stock: not low
        ProductVariant inactive = newVariant(p, "XS", "Red", 0, null);
        inactive.setActive(false);
        variantRepository.saveAndFlush(inactive);              // inactive variants are ignored

        JsonNode after = summary();
        assertThat(after.get("lowStockVariants").asLong() - before.get("lowStockVariants").asLong()).isEqualTo(2);
        assertThat(after.get("lowStockProducts").asLong() - before.get("lowStockProducts").asLong()).isEqualTo(1);
    }

    @Test
    void recentOrdersAreNewestFirstWithCustomerAndLimit() throws Exception {
        TestAuth.TestUser buyer = testAuth.newCustomer();
        User u = user(buyer);
        Instant far = Instant.now().plus(3650, ChronoUnit.DAYS);
        Order older = newOrder(u, OrderStatus.PLACED, "11.00", far);
        Order newer = newOrder(u, OrderStatus.DELIVERED, "22.00", far.plus(1, ChronoUnit.DAYS));

        mvc.perform(asAdmin(get("/api/v1/admin/dashboard/recent-orders")).param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].orderNumber").value(newer.getOrderNumber()))
                .andExpect(jsonPath("$.data[0].customerEmail").value(buyer.email()))
                .andExpect(jsonPath("$.data[0].customerName").value(u.getName()))
                .andExpect(jsonPath("$.data[0].status").value("DELIVERED"))
                .andExpect(jsonPath("$.data[0].totalAmount").value(22.0))
                .andExpect(jsonPath("$.data[1].orderNumber").value(older.getOrderNumber()));

        mvc.perform(asAdmin(get("/api/v1/admin/dashboard/recent-orders")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(org.hamcrest.Matchers.lessThanOrEqualTo(10)));
    }

    @Test
    void invalidRangeIsRejected() throws Exception {
        mvc.perform(asAdmin(get("/api/v1/admin/dashboard/sales")).param("range", "5y"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_RANGE"));
    }
}
