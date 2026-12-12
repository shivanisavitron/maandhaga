package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

/** Headline numbers of the admin dashboard. See docs/api/adminops.md for the exact definitions. */
public record DashboardSummaryDto(
        BigDecimal totalRevenue,
        BigDecimal todayRevenue,
        BigDecimal monthRevenue,
        long totalOrders,
        long todayOrders,
        long monthOrders,
        long pendingOrders,
        long completedOrders,
        long totalCustomers,
        long newCustomersThisMonth,
        long lowStockProducts,
        long lowStockVariants,
        int lowStockThreshold,
        long pendingReviews,
        long newsletterSubscribers,
        Map<String, Long> ordersByStatus,
        String timeZone,
        Instant asOf) {
}
