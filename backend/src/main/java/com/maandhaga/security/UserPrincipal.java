package com.maandhaga.security;

import java.io.Serializable;
import java.util.Set;

/**
 * Authenticated user as stored in the Spring {@code Authentication} principal.
 * Role names are plain ({@code CUSTOMER}, {@code ADMIN}, {@code SUPER_ADMIN}), without the {@code ROLE_} prefix.
 */
public record UserPrincipal(Long id, String email, Set<String> roles) implements Serializable {

    public UserPrincipal {
        roles = roles == null ? Set.of() : Set.copyOf(roles);
    }

    public boolean hasRole(String role) {
        return roles.contains(role);
    }
}
