package com.maandhaga.support;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.JwtService;

/**
 * Test helper that creates uniquely named users straight through the repositories (no HTTP, no login throttling)
 * and returns REAL access tokens signed by {@link JwtService}.
 *
 * <pre>
 * &#64;Autowired TestAuth auth;
 * mvc.perform(get("/api/v1/me").header("Authorization", TestAuth.bearer(auth.customerToken())));
 * TestAuth.TestUser alice = auth.newCustomer();   // id, email, password, token
 * </pre>
 *
 * Users are never deleted (e-mails are unique per call), so the helper is safe in non-transactional tests; in a
 * {@code @Transactional} test they are rolled back with it.
 */
@Component
public class TestAuth {

    /** Plain password of every user created here (satisfies the password policy). */
    public static final String PASSWORD = "Test@12345";

    private static volatile String passwordHash;

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public TestAuth(UserRepository users, RoleRepository roles, PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this.users = users;
        this.roles = roles;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    /** A created user plus an access token for it. {@code token} has no "Bearer " prefix. */
    public record TestUser(Long id, String email, String password, RoleName role, String token) {
        public String bearer() {
            return TestAuth.bearer(token);
        }
    }

    public static String bearer(String token) {
        return "Bearer " + token;
    }

    public String customerToken() {
        return newCustomer().token();
    }

    public String adminToken() {
        return newAdmin().token();
    }

    public String superAdminToken() {
        return newSuperAdmin().token();
    }

    public TestUser newCustomer() {
        return create(RoleName.CUSTOMER);
    }

    public TestUser newAdmin() {
        return create(RoleName.ADMIN);
    }

    public TestUser newSuperAdmin() {
        return create(RoleName.SUPER_ADMIN);
    }

    /** Creates an ACTIVE user with exactly one role (the hierarchy grants the lower ones). */
    public TestUser create(RoleName roleName) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String email = roleName.name().toLowerCase().replace('_', '-') + "-" + suffix + "@maandhaga.test";
        User user = new User();
        user.setName("Test " + roleName.name() + " " + suffix);
        user.setEmail(email);
        user.setPasswordHash(hash());
        user.setStatus(UserStatus.ACTIVE);
        Role role = roles.findByName(roleName).orElseThrow();
        Set<Role> set = new HashSet<>();
        set.add(role);
        user.setRoles(set);
        user = users.saveAndFlush(user);
        String token = jwtService.generateAccessToken(user.getId(), email, Set.of(roleName.name()));
        return new TestUser(user.getId(), email, PASSWORD, roleName, token);
    }

    /** A fresh access token for an existing user (e.g. after changing its roles). */
    public String tokenFor(User user) {
        Set<String> names = new HashSet<>();
        user.getRoles().forEach(r -> names.add(r.getName().name()));
        return jwtService.generateAccessToken(user.getId(), user.getEmail(), names);
    }

    private String hash() {
        String h = passwordHash;
        if (h == null) {
            synchronized (TestAuth.class) {
                if (passwordHash == null) {
                    passwordHash = passwordEncoder.encode(PASSWORD); // BCrypt(12) is slow: do it once
                }
                h = passwordHash;
            }
        }
        return h;
    }
}
