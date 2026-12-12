package com.maandhaga.controller.admin;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.adminops.DashboardSummaryDto;
import com.maandhaga.dto.response.adminops.RecentOrderDto;
import com.maandhaga.dto.response.adminops.SalesSeriesDto;
import com.maandhaga.service.adminops.DashboardService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - dashboard", description = "Sales and operations figures (ADMIN)")
public class AdminDashboardController {

    private final DashboardService dashboard;

    public AdminDashboardController(DashboardService dashboard) {
        this.dashboard = dashboard;
    }

    @GetMapping("/summary")
    @Operation(summary = "Headline numbers: revenue (total/today/month), orders, customers, low stock, pending reviews")
    public ApiResponse<DashboardSummaryDto> summary() {
        return ApiResponse.ok(dashboard.summary());
    }

    @GetMapping("/sales")
    @Operation(summary = "Zero-filled revenue and order-count series (range 7d|30d|12m, Indian calendar) plus the top 5 products")
    public ApiResponse<SalesSeriesDto> sales(@RequestParam(defaultValue = "7d") String range) {
        return ApiResponse.ok(dashboard.sales(range));
    }

    @GetMapping("/recent-orders")
    @Operation(summary = "Newest orders (limit 1..50, default 10)")
    public ApiResponse<List<RecentOrderDto>> recentOrders(@RequestParam(required = false) Integer limit) {
        return ApiResponse.ok(dashboard.recentOrders(limit));
    }
}
