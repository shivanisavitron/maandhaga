package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;

/** One bucket of the sales series: {@code period} is yyyy-MM-dd (daily) or yyyy-MM (monthly), Indian calendar. */
public record SalesPointDto(String period, BigDecimal revenue, long orders) {
}
