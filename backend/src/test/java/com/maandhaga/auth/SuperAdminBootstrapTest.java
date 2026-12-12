package com.maandhaga.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.function.Consumer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.SuperAdminBootstrap;

/** Pure unit test of the creation paths (no database): mocked repositories, real BCrypt. */
class SuperAdminBootstrapTest {

    private UserRepository users;
    private RoleRepository roles;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private TransactionTemplate tx;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        roles = mock(RoleRepository.class);
        tx = mock(TransactionTemplate.class);
        org.mockito.Mockito.doAnswer(inv -> {
            inv.<Consumer<TransactionStatus>>getArgument(0).accept(null);
            return null;
        }).when(tx).executeWithoutResult(any());
        Role role = new Role();
        role.setName(RoleName.SUPER_ADMIN);
        when(roles.findByName(RoleName.SUPER_ADMIN)).thenReturn(Optional.of(role));
    }

    private SuperAdminBootstrap bootstrap(String email, String password) {
        return new SuperAdminBootstrap(users, roles, encoder, tx, email, password, "Boss");
    }

    @Test
    void createsTheSuperAdminWithAHashedPasswordWhenNoneExists() {
        when(users.existsByRoles_Name(RoleName.SUPER_ADMIN)).thenReturn(false);
        when(users.existsByEmailIgnoreCase("boss@maandhaga.test")).thenReturn(false);

        bootstrap("  Boss@Maandhaga.test ", "Str0ngBootstrapPw").run(null);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        User user = saved.getValue();
        assertThat(user.getEmail()).isEqualTo("boss@maandhaga.test");
        assertThat(user.getName()).isEqualTo("Boss");
        assertThat(user.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(user.getRoles()).extracting(Role::getName).containsExactly(RoleName.SUPER_ADMIN);
        assertThat(user.getPasswordHash()).isNotEqualTo("Str0ngBootstrapPw").startsWith("$2");
        assertThat(encoder.matches("Str0ngBootstrapPw", user.getPasswordHash())).isTrue();
    }

    @Test
    void doesNothingWhenASuperAdminAlreadyExists() {
        when(users.existsByRoles_Name(RoleName.SUPER_ADMIN)).thenReturn(true);
        bootstrap("boss@maandhaga.test", "Str0ngBootstrapPw").run(null);
        verify(users, never()).save(any());
    }

    @Test
    void doesNothingWithoutCredentialsOrWithAShortPassword() {
        when(users.existsByRoles_Name(RoleName.SUPER_ADMIN)).thenReturn(false);
        bootstrap("", "Str0ngBootstrapPw").run(null);
        bootstrap("boss@maandhaga.test", "").run(null);
        bootstrap("boss@maandhaga.test", "short").run(null);
        verify(users, never()).save(any());
    }

    @Test
    void doesNotTakeOverAnExistingAccountWithThatEmail() {
        when(users.existsByRoles_Name(RoleName.SUPER_ADMIN)).thenReturn(false);
        when(users.existsByEmailIgnoreCase("boss@maandhaga.test")).thenReturn(true);
        bootstrap("boss@maandhaga.test", "Str0ngBootstrapPw").run(null);
        verify(users, never()).save(any());
    }

    @Test
    void neverThrowsEvenWhenTheDatabaseFails() {
        when(users.existsByRoles_Name(RoleName.SUPER_ADMIN)).thenThrow(new IllegalStateException("db down"));
        bootstrap("boss@maandhaga.test", "Str0ngBootstrapPw").run(null);
        verify(users, never()).save(any());
    }
}
