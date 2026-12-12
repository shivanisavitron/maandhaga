package com.maandhaga.dto.response.cms;

import java.time.Instant;

/** A published CMS page. {@code bodyHtml} was sanitised on write and is safe to render as HTML. */
public record PublicPageDto(String slug, String title, String bodyHtml, String seoTitle, String seoDescription,
        Instant updatedAt) {
}
