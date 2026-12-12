package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotNull;

public record CouponEnabledRequest(@NotNull(message = "is required") Boolean enabled) {
}
