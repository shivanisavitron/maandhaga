package com.maandhaga.dto.request.cms;

import java.util.List;

import com.maandhaga.entity.enums.MenuGroup;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The complete, ordered list of item ids of one menu. */
public record MenuReorderRequest(
        @NotNull MenuGroup menu,
        @NotEmpty @Size(max = 500) List<@NotNull Long> ids) {
}
