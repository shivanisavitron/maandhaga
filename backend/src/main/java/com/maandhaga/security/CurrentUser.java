package com.maandhaga.security;

import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import com.maandhaga.exception.UnauthorizedException;

/**
 * Static access to the user of the current request. Reads {@link UserPrincipal} from the SecurityContext.
 * For other principal types (for example {@code @WithMockUser}) it falls back to a numeric
 * {@code Authentication.getName()} and to the granted authorities.
 */
public final class CurrentUser {

    private static final String ROLE_PREFIX = "ROLE_";

    private CurrentUser() {
    }

    /** The authenticated, non-anonymous Authentication, if any. */
    private static Optional<Authentication> authentication() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return Optional.empty();
        }
        return Optional.of(auth);
    }

    public static Optional<UserPrincipal> principal() {
        return authentication()
                .map(Authentication::getPrincipal)
                .filter(UserPrincipal.class::isInstance)
                .map(UserPrincipal.class::cast);
    }

    /** The current user's id, or {@code null} for anonymous requests. */
    public static Long id() {
        Optional<Authentication> auth = authentication();
        if (auth.isEmpty()) {
            return null;
        }
        if (auth.get().getPrincipal() instanceof UserPrincipal p) {
            return p.id();
        }
        try {
            return Long.valueOf(auth.get().getName());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** The current user's id; throws {@link UnauthorizedException} (401) when nobody is signed in. */
    public static long requireId() {
        Long id = id();
        if (id == null) {
            throw new UnauthorizedException("Authentication required");
        }
        return id;
    }

    public static String email() {
        return principal().map(UserPrincipal::email).orElse(null);
    }

    public static boolean isAuthenticated() {
        return id() != null;
    }

    /** Role names without the {@code ROLE_} prefix. */
    public static Set<String> roles() {
        Optional<UserPrincipal> p = principal();
        if (p.isPresent()) {
            return p.get().roles();
        }
        return authentication()
                .map(a -> a.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(CurrentUser::stripPrefix)
                        .collect(Collectors.toUnmodifiableSet()))
                .orElse(Set.of());
    }

    public static boolean hasRole(String role) {
        return roles().contains(stripPrefix(role));
    }

    /** True for ADMIN and SUPER_ADMIN. */
    public static boolean isAdmin() {
        Set<String> roles = roles();
        return roles.contains("ADMIN") || roles.contains("SUPER_ADMIN");
    }

    public static boolean isSuperAdmin() {
        return roles().contains("SUPER_ADMIN");
    }

    private static String stripPrefix(String role) {
        return role != null && role.startsWith(ROLE_PREFIX) ? role.substring(ROLE_PREFIX.length()) : role;
    }
}
