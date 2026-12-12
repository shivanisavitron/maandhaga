package com.maandhaga.dto.request;

import com.maandhaga.service.ReturnAction;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** PATCH admin/returns/{id} body. {@code note} is required for REJECT; {@code restock} only counts for MARK_RECEIVED. */
public record AdminReturnActionRequest(
        @NotNull(message = "is required") ReturnAction action,
        @Size(max = 1000, message = "must be at most 1000 characters") String note,
        Boolean restock) {
}
