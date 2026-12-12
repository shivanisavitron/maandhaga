package com.maandhaga.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import com.maandhaga.exception.UnauthorizedException;

class CurrentUserTest {

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private static void login(UserPrincipal p) {
        var authorities = p.roles().stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(p, null, authorities));
    }

    @Test
    void noAuthenticationMeansAnonymous() {
        assertThat(CurrentUser.id()).isNull();
        assertThat(CurrentUser.isAuthenticated()).isFalse();
        assertThat(CurrentUser.isAdmin()).isFalse();
        assertThat(CurrentUser.roles()).isEmpty();
        assertThatThrownBy(CurrentUser::requireId).isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void anonymousTokenIsNotAUser() {
        SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken(
                "key", "anonymousUser", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));
        assertThat(CurrentUser.isAuthenticated()).isFalse();
        assertThat(CurrentUser.id()).isNull();
    }

    @Test
    void readsUserPrincipal() {
        login(new UserPrincipal(42L, "a@b.c", Set.of("CUSTOMER")));
        assertThat(CurrentUser.id()).isEqualTo(42L);
        assertThat(CurrentUser.requireId()).isEqualTo(42L);
        assertThat(CurrentUser.email()).isEqualTo("a@b.c");
        assertThat(CurrentUser.isAuthenticated()).isTrue();
        assertThat(CurrentUser.isAdmin()).isFalse();
        assertThat(CurrentUser.hasRole("CUSTOMER")).isTrue();
        assertThat(CurrentUser.hasRole("ROLE_CUSTOMER")).isTrue();
    }

    @Test
    void adminAndSuperAdminAreAdmins() {
        login(new UserPrincipal(1L, "x@y.z", Set.of("ADMIN")));
        assertThat(CurrentUser.isAdmin()).isTrue();
        assertThat(CurrentUser.isSuperAdmin()).isFalse();
        login(new UserPrincipal(2L, "s@y.z", Set.of("SUPER_ADMIN")));
        assertThat(CurrentUser.isAdmin()).isTrue();
        assertThat(CurrentUser.isSuperAdmin()).isTrue();
    }

    @Test
    void fallsBackToNumericNameAndAuthoritiesForOtherPrincipals() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "77", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        assertThat(CurrentUser.id()).isEqualTo(77L);
        assertThat(CurrentUser.isAdmin()).isTrue();

        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "user", null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))));
        assertThat(CurrentUser.id()).isNull();
        assertThat(CurrentUser.isAuthenticated()).isFalse();
    }

    @Test
    void principalCopiesRoles() {
        assertThat(new UserPrincipal(1L, "a@b.c", null).roles()).isEmpty();
    }
}
