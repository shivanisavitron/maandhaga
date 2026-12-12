package com.maandhaga.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record ReviewRequest(
        @Min(value = 1, message = "must be between 1 and 5") @Max(value = 5, message = "must be between 1 and 5") int rating,
        @Size(max = 150, message = "must be at most 150 characters") String title,
        @Size(max = 2000, message = "must be at most 2000 characters") String body) {
}
