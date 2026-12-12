package com.maandhaga.dto.request;

import jakarta.validation.constraints.Size;

/** Optional body of POST admin/orders/{id}/confirm-cod. */
public record AdminOrderNoteRequest(@Size(max = 500, message = "must be at most 500 characters") String note) {
}
