package com.maandhaga.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.SuperAdminBootstrap;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

class SuperAdminBootstrapIntegrationTest extends AbstractIntegrationTest {

    @Autowired SuperAdminBootstrap bootstrap;
    @Autowired UserRepository users;
    @Autowired TestAuth testAuth;

    @Test
    void runningTheBootstrapAgainNeverCreatesMoreSuperAdmins() {
        testAuth.newSuperAdmin(); // guarantees that at least one exists
        long before = users.countByRoles_Name(RoleName.SUPER_ADMIN);
        long usersBefore = users.count();
        assertThat(before).isGreaterThanOrEqualTo(1);

        bootstrap.run(null);
        bootstrap.run(null);

        assertThat(users.countByRoles_Name(RoleName.SUPER_ADMIN)).isEqualTo(before);
        assertThat(users.count()).isEqualTo(usersBefore);
    }
}
