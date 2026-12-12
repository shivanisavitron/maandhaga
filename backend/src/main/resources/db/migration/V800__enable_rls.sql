-- V800: Supabase hardening (also valid on plain PostgreSQL).
--
-- Supabase publishes every table of the "public" schema through its auto-generated REST/GraphQL API, readable and
-- writable with the public "anon" key unless Row Level Security (RLS) is enabled. MAANDHAGA never uses that API:
-- the Spring backend is the only client and it connects with the database owner role, which bypasses RLS.
-- So we switch RLS ON for every table and add NO policies: with RLS enabled and no policy, the anon and
-- authenticated roles can neither read nor write anything. Belt and braces, we also revoke their privileges.
--
-- Rules for later migrations: every new table must be followed, in the migration that creates it, by
--     ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;
-- (this migration only covers tables that exist when it runs: on a fresh database the 500..799 migrations of other
-- tasks run before it and are covered, but a database that already applied V800 is not, so be explicit;
-- RlsMigrationTest checks every table of a freshly migrated database).
-- Never add a policy that allows anon or authenticated access.
--
-- flyway_schema_history is skipped on purpose: Flyway writes to it while this very migration runs. Its exposure
-- through the Supabase API is closed by the REVOKEs below instead.

DO $$
DECLARE
    t record;
BEGIN
    FOR t IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> 'flyway_schema_history'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END
$$;

-- Supabase roles only exist on Supabase; every statement is guarded so the migration also runs on plain Postgres.
DO $$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
            -- objects created later by the role that runs migrations must not be exposed either
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
        END IF;
    END LOOP;

    -- Supabase's own default grants are attached to the "postgres" role (which is usually the migrating role,
    -- covered above) and to supabase_admin; revoke those too when this role is allowed to.
    FOREACH r IN ARRAY ARRAY['postgres', 'supabase_admin']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
           AND r <> current_user
           AND pg_has_role(current_user, r, 'MEMBER') THEN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM anon', r);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon', r);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon', r);
            END IF;
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated', r);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated', r);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM authenticated', r);
            END IF;
        END IF;
    END LOOP;
END
$$;
