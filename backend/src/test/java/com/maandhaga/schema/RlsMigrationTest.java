package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;

import com.maandhaga.entity.Product;
import com.maandhaga.entity.User;

/**
 * V800 (Supabase hardening). The backend connects as the table owner, which bypasses Row Level Security, so these
 * tests prove two things: (1) the application keeps working with RLS enabled, and (2) RLS really is enabled on every
 * table with no policies, so a role that is NOT the owner (what Supabase's anon/authenticated API roles are) gets
 * nothing even when it has been granted privileges. Note the local test user is a superuser and would bypass RLS
 * anyway, which is why (2) checks the catalog and probes with a throw-away non-owner role instead of trusting (1).
 */
class RlsMigrationTest extends AbstractSchemaTest {

    @Test
    void everyPublicTableHasRlsEnabledWithoutForceAndWithoutPolicies() {
        List<String> withoutRls = jdbc.queryForList("select c.relname from pg_class c "
                + "where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') "
                + "and c.relname <> 'flyway_schema_history' and not c.relrowsecurity", String.class);
        assertThat(withoutRls).as("tables without ROW LEVEL SECURITY (add ALTER TABLE ... ENABLE ROW LEVEL SECURITY "
                + "to the migration that creates them)").isEmpty();
        List<String> forced = jdbc.queryForList("select c.relname from pg_class c "
                + "where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relforcerowsecurity", String.class);
        assertThat(forced).as("FORCE ROW LEVEL SECURITY would lock out the table owner (the backend)").isEmpty();
        Integer policies = jdbc.queryForObject("select count(*) from pg_policies where schemaname = 'public'", Integer.class);
        assertThat(policies).as("no policy may ever allow anon access").isZero();
        Integer tables = jdbc.queryForObject("select count(*) from pg_class where relnamespace = 'public'::regnamespace "
                + "and relkind = 'r' and relrowsecurity", Integer.class);
        assertThat(tables).isGreaterThanOrEqualTo(39);
    }

    @Test
    void supabaseApiRolesHaveNoPrivilegesWhenTheyExist() {
        List<String> roles = jdbc.queryForList("select rolname from pg_roles where rolname in ('anon', 'authenticated')", String.class);
        for (String role : roles) {
            Integer granted = jdbc.queryForObject("select count(*) from information_schema.role_table_grants "
                    + "where grantee = ? and table_schema = 'public'", Integer.class, role);
            assertThat(granted).as("privileges of %s on public tables", role).isZero();
        }
    }

    @Test
    void applicationCanStillReadAndWriteAsTableOwner() {
        User user = newUser();
        assertThat(userRepository.findById(user.getId())).isPresent();
        Product product = newProduct();
        product.setFabric("Cotton");
        productRepository.saveAndFlush(product);
        assertThat(jdbc.queryForObject("select fabric from products where id = ?", String.class, product.getId())).isEqualTo("Cotton");
        assertThat(jdbc.queryForObject("select count(*) from roles", Integer.class)).isEqualTo(3);
        assertThat(jdbc.update("delete from products where id = ?", product.getId())).isEqualTo(1);
    }

    @Test
    void aNonOwnerRoleSeesNothingEvenWithGrants() {
        Boolean mayCreateRoles = jdbc.queryForObject("select rolsuper or rolcreaterole from pg_roles where rolname = current_user",
                Boolean.class);
        assumeTrue(Boolean.TRUE.equals(mayCreateRoles), "needs a role that may CREATE ROLE (local docker user)");
        newUser();
        // all of this is rolled back with the test transaction (role DDL is transactional in PostgreSQL)
        jdbc.execute("create role rls_probe nologin");
        Boolean superuser = jdbc.queryForObject("select rolsuper from pg_roles where rolname = current_user", Boolean.class);
        if (!Boolean.TRUE.equals(superuser)) {
            // PostgreSQL 16: a CREATEROLE user (Supabase's "postgres") does not get SET privilege on roles it creates
            jdbc.execute("grant rls_probe to current_user with set true");
        }
        jdbc.execute("grant select, insert, update, delete on all tables in schema public to rls_probe");
        jdbc.execute("grant usage on all sequences in schema public to rls_probe");
        jdbc.execute("grant usage on schema public to rls_probe");
        jdbc.execute("set local role rls_probe");
        try {
            assertThat(jdbc.queryForObject("select count(*) from users", Integer.class))
                    .as("RLS without policies hides every row from a non-owner").isZero();
            assertThat(jdbc.queryForObject("select count(*) from products", Integer.class)).isZero();
            jdbc.execute("savepoint probe_write");
            assertThatThrownBy(() -> jdbc.update("insert into roles (name) values ('ADMIN')"))
                    .isInstanceOf(DataAccessException.class)
                    .hasStackTraceContaining("row-level security");
            jdbc.execute("rollback to savepoint probe_write");
        } finally {
            jdbc.execute("reset role");
        }
        assertThat(jdbc.queryForObject("select count(*) from users", Integer.class)).as("owner still sees rows").isGreaterThan(0);
    }
}
