package com.maandhaga.config;

import java.util.Optional;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Enables JPA auditing. The auditor is the authenticated user's id: {@code Authentication.getName()} parsed as a
 * Long. Anonymous or non-numeric principals yield no auditor (created_by / updated_by stay NULL).
 */
@Configuration
@EnableJpaAuditing(auditorAwareRef = "auditorAware")
public class JpaAuditingConfig {

    @Bean
    public AuditorAware<Long> auditorAware() {
        return () -> {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
                return Optional.empty();
            }
            String name = auth.getName();
            if (name == null || name.isBlank()) {
                return Optional.empty();
            }
            try {
                return Optional.of(Long.parseLong(name.trim()));
            } catch (NumberFormatException e) {
                return Optional.empty();
            }
        };
    }
}
