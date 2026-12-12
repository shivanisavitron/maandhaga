package com.maandhaga.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import com.maandhaga.dto.request.RegisterRequest;
import com.maandhaga.entity.PasswordResetToken;
import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.PasswordResetTokenRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.AuthProperties;
import com.maandhaga.security.JwtProperties;
import com.maandhaga.security.JwtService;
import com.maandhaga.security.TokenHasher;
import com.maandhaga.service.ClientInfo;
import com.maandhaga.service.MailService;

/** Mail side effects of the auth service with every collaborator mocked (no database, no Spring). */
class AuthServiceMailTest {

    private UserRepository users;
    private RoleRepository roles;
    private PasswordResetTokenRepository resetTokens;
    private MailService mail;
    private AuthServiceImpl service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        roles = mock(RoleRepository.class);
        resetTokens = mock(PasswordResetTokenRepository.class);
        mail = mock(MailService.class);
        RefreshTokenRepository refreshTokens = mock(RefreshTokenRepository.class);
        JwtProperties jwt = new JwtProperties();
        jwt.setSecret("unit-test-secret-unit-test-secret-0123456789");
        SessionIssuer sessions = new SessionIssuer(refreshTokens, new JwtService(jwt), jwt);
        service = new AuthServiceImpl(users, roles, refreshTokens, resetTokens, new BCryptPasswordEncoder(4),
                sessions, mail, new AuthProperties(), "http://shop.example/");
    }

    private User user(String email, UserStatus status) {
        User u = new User();
        u.setId(5L);
        u.setName("Asha");
        u.setEmail(email);
        u.setStatus(status);
        return u;
    }

    @Test
    void forgotPasswordMailsALinkBuiltFromTheAppBaseUrlAndStoresOnlyTheHash() {
        User u = user("asha@example.com", UserStatus.ACTIVE);
        when(users.findByEmailIgnoreCase("asha@example.com")).thenReturn(Optional.of(u));
        when(users.getReferenceById(5L)).thenReturn(u);

        service.forgotPassword("  Asha@Example.com ", new ClientInfo("1.2.3.4", "ua"));

        ArgumentCaptor<String> url = ArgumentCaptor.forClass(String.class);
        verify(mail).sendPasswordReset(eq("asha@example.com"), eq("Asha"), url.capture());
        assertThat(url.getValue()).startsWith("http://shop.example/reset-password?token=");
        String raw = url.getValue().substring(url.getValue().indexOf("token=") + 6);
        assertThat(raw).hasSize(43);

        ArgumentCaptor<PasswordResetToken> saved = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(resetTokens).save(saved.capture());
        assertThat(saved.getValue().getTokenHash()).isEqualTo(TokenHasher.sha256(raw)).isNotEqualTo(raw);
        assertThat(Duration.between(Instant.now(), saved.getValue().getExpiresAt()).toMinutes())
                .isBetween(28L, 30L);
        verify(resetTokens).invalidateAllForUser(eq(5L), any(Instant.class));
    }

    @Test
    void forgotPasswordSilentlyIgnoresUnknownAndBlockedAccounts() {
        when(users.findByEmailIgnoreCase("ghost@example.com")).thenReturn(Optional.empty());
        when(users.findByEmailIgnoreCase("blocked@example.com"))
                .thenReturn(Optional.of(user("blocked@example.com", UserStatus.BLOCKED)));

        service.forgotPassword("ghost@example.com", new ClientInfo("1.2.3.4", null));
        service.forgotPassword("blocked@example.com", new ClientInfo("1.2.3.4", null));

        verify(mail, never()).sendPasswordReset(anyString(), anyString(), anyString());
        verify(resetTokens, never()).save(any());
    }

    @Test
    void forgotPasswordIsThrottledPerEmailWithoutRevealingIt() {
        User u = user("asha@example.com", UserStatus.ACTIVE);
        when(users.findByEmailIgnoreCase("asha@example.com")).thenReturn(Optional.of(u));
        when(users.getReferenceById(5L)).thenReturn(u);

        for (int i = 0; i < 6; i++) {
            service.forgotPassword("asha@example.com", new ClientInfo("9.9.9." + i, null));
        }
        verify(mail, org.mockito.Mockito.times(3)).sendPasswordReset(anyString(), anyString(), anyString());
    }

    @Test
    void registrationSendsTheWelcomeMailAndCreatesACustomer() {
        Role customer = new Role();
        customer.setName(RoleName.CUSTOMER);
        when(roles.findByName(RoleName.CUSTOMER)).thenReturn(Optional.of(customer));
        when(users.existsByEmailIgnoreCase("new@example.com")).thenReturn(false);
        when(users.saveAndFlush(any(User.class))).thenAnswer(inv -> {
            User saved = inv.getArgument(0);
            saved.setId(11L);
            return saved;
        });

        var result = service.register(new RegisterRequest("New User", " New@Example.com", null, "Passw0rdOk"),
                new ClientInfo("1.1.1.1", null));

        verify(mail).sendWelcome("new@example.com", "New User");
        assertThat(result.response().user().roles()).containsExactly("CUSTOMER");
        assertThat(result.refreshToken()).hasSize(43);
    }
}
