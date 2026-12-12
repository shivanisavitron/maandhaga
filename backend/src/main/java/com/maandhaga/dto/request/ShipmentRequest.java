package com.maandhaga.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** POST admin/orders/{id}/shipment body. */
public record ShipmentRequest(
        @NotBlank(message = "is required") @Size(max = 100, message = "must be at most 100 characters") String courier,
        @Size(max = 100, message = "must be at most 100 characters") String trackingNumber,
        @Size(max = 500, message = "must be at most 500 characters")
        @Pattern(regexp = "^$|^(?i:https?)://\\S+$", message = "must be an http(s) link") String trackingUrl) {
}
