package com.maandhaga.security;

import java.io.IOException;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.UserRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Reads {@code Authorization: Bearer <jwt>}. A valid token for an existing, ACTIVE user becomes a
 * {@link JwtAuthentication} (principal {@link UserPrincipal}; roles come from the database so role changes apply
 * immediately). Anything else leaves the request anonymous, and protected paths then answer 401.
 * <p>Deliberately NOT a Spring bean: SecurityConfig creates it, so the servlet container does not register it twice.
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthFilter.class);
    private static final String BEARER = "Bearer ";

    private final JwtService jwtService;
    private final UserRepository userRepository;

    public JwtAuthFilter(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.regionMatches(true, 0, BEARER, 0, BEARER.length())
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            authenticate(header.substring(BEARER.length()).trim());
        }
        chain.doFilter(request, response);
    }

    private void authenticate(String token) {
        jwtService.parse(token).ifPresent(claims -> {
            try {
                userRepository.findWithRolesById(claims.id()).ifPresent(user -> {
                    if (user.getStatus() == UserStatus.BLOCKED) {
                        log.debug("Rejected token of blocked user {}", user.getId());
                        return;
                    }
                    SecurityContextHolder.getContext().setAuthentication(new JwtAuthentication(toPrincipal(user)));
                });
            } catch (RuntimeException e) {
                // Never fail the request because of an auth lookup problem: stay anonymous (-> 401).
                log.warn("Could not load user for access token: {}", e.getMessage());
            }
        });
    }

    /** Principal for a user whose roles are already loaded. */
    public static UserPrincipal toPrincipal(User user) {
        Set<String> roles = user.getRoles().stream().map(Role::getName).map(Enum::name).collect(Collectors.toSet());
        return new UserPrincipal(user.getId(), user.getEmail(), roles);
    }
}
