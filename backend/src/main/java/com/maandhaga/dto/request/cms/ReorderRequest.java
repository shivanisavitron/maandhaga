package com.maandhaga.dto.request.cms;

import java.util.List;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The complete list of ids in the desired order; it must contain every existing id exactly once. */
public record ReorderRequest(@NotEmpty @Size(max = 500) List<@NotNull Long> ids) {
}
