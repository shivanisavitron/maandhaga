package com.maandhaga.security;

import java.util.Collection;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * Authenticated request principal. {@link #getName()} is the user id as a decimal string (JPA auditing parses it),
 * which {@code UsernamePasswordAuthenticationToken} would not give for a {@link UserPrincipal} record.
 */
public class JwtAuthentication extends AbstractAuthenticationToken {

    private final UserPrincipal principal;

    public JwtAuthentication(UserPrincipal principal) {
        super(authorities(principal));
        this.principal = principal;
        setAuthenticated(true);
    }

    private static Collection<GrantedAuthority> authorities(UserPrincipal principal) {
        return principal.roles().stream()
                .sorted()
                .<GrantedAuthority>map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .toList();
    }

    @Override
    public Object getCredentials() {
        return null;
    }

    @Override
    public UserPrincipal getPrincipal() {
        return principal;
    }

    @Override
    public String getName() {
        return String.valueOf(principal.id());
    }
}
