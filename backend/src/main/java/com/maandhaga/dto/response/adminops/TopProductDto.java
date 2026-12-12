package com.maandhaga.dto.response.adminops;

import java.math.BigDecimal;

public record TopProductDto(Long productId, String name, String slug, String imageUrl, long unitsSold,
        BigDecimal revenue) {
}
