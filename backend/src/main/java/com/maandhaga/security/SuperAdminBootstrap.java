package com.maandhaga.security;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;

/**
 * Creates the first SUPER_ADMIN from SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD / SUPERADMIN_NAME when no SUPER_ADMIN
 * exists. Idempotent, never throws (a failure must not stop the application) and never logs the password.
 */
@Component
public class SuperAdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SuperAdminBootstrap.class);

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate tx;
    private final String email;
    private final String password;
    private final String name;

    public SuperAdminBootstrap(UserRepository users, RoleRepository roles, PasswordEncoder passwordEncoder,
            TransactionTemplate tx,
            @Value("${maandhaga.superadmin.email:}") String email,
            @Value("${maandhaga.superadmin.password:}") String password,
            @Value("${maandhaga.superadmin.name:Super Admin}") String name) {
        this.users = users;
        this.roles = roles;
        this.passwordEncoder = passwordEncoder;
        this.tx = tx;
        this.email = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        this.password = password == null ? "" : password;
        this.name = name == null || name.isBlank() ? "Super Admin" : name.trim();
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            tx.executeWithoutResult(status -> bootstrap());
        } catch (RuntimeException e) {
            log.error("Super admin bootstrap failed: {}", e.getClass().getSimpleName());
        }
    }

    private void bootstrap() {
        if (users.existsByRoles_Name(RoleName.SUPER_ADMIN)) {
            log.debug("A SUPER_ADMIN already exists; bootstrap skipped");
            return;
        }
        if (email.isEmpty() || password.isEmpty()) {
            log.warn("No SUPER_ADMIN exists and SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD are not set; "
                    + "no super admin was created");
            return;
        }
        if (password.length() < 8 || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            log.warn("SUPERADMIN_PASSWORD must be 8-72 bytes long; no super admin was created");
            return;
        }
        if (users.existsByEmailIgnoreCase(email)) {
            log.warn("A user with the SUPERADMIN_EMAIL address already exists but is not a SUPER_ADMIN; "
                    + "no super admin was created (promote that user from the admin screen or DB)");
            return;
        }
        Role superAdmin = roles.findByName(RoleName.SUPER_ADMIN)
                .orElseThrow(() -> new IllegalStateException("Role SUPER_ADMIN is missing"));
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setStatus(UserStatus.ACTIVE);
        user.setEmailVerified(true);
        Set<Role> userRoles = new HashSet<>();
        userRoles.add(superAdmin);
        user.setRoles(userRoles);
        users.save(user);
        log.info("Bootstrapped the first SUPER_ADMIN account ({}). Change its password after the first login.", email);
        if (password.length() < 12) {
            log.warn("The bootstrap super admin password is short; please change it after the first login");
        }
    }
}
