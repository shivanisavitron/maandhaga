package com.maandhaga.dto.request.cms;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Create/update a page. {@code bodyHtml} is sanitised with an allow-list on write. A null {@code published}
 * keeps the current value (true on create).
 */
public record CmsPageRequest(
        @NotBlank @Size(max = 120) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$",
                message = "Use lower-case letters, digits and single hyphens") String slug,
        @NotBlank @Size(max = 200) String title,
        @Size(max = 200000) String bodyHtml,
        @Size(max = 200) String seoTitle,
        @Size(max = 400) String seoDescription,
        Boolean published) {
}
