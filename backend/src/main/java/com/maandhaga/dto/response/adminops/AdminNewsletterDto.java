package com.maandhaga.dto.response.adminops;

import java.time.Instant;

import com.maandhaga.entity.enums.NewsletterStatus;

public record AdminNewsletterDto(Long id, String email, NewsletterStatus status, Instant subscribedAt,
        Instant unsubscribedAt) {
}
