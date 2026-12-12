package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;
import java.util.List;

/** Zero-filled revenue / order-count series plus the top products of the same window. */
public record SalesSeriesDto(
        String range,
        String granularity,
        String from,
        String to,
        String timeZone,
        List<SalesPointDto> points,
        BigDecimal totalRevenue,
        long totalOrders,
        List<TopProductDto> topProducts) {
}
