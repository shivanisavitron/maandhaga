package com.maandhaga.support;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

/**
 * Base class for every Spring integration test.
 * <p>All subclasses share ONE cached application context (same config), so the schema is cleaned and migrated
 * once per test JVM. Because the database is shared, tests must either be {@code @Transactional} (rolled back)
 * or create uniquely-named data and clean up after themselves. Never assume an empty table other than the
 * seed data created by migrations.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestFlywayConfig.class)
public abstract class AbstractIntegrationTest {
}
