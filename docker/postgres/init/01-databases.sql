-- Runs once, the first time the postgres container initialises an empty data volume (docker-entrypoint-initdb.d).
-- It executes as POSTGRES_USER (superuser, owner of the default database), so the databases created here are owned
-- by the application user and that user may create objects in their public schema (PostgreSQL 15+ requirement).
--   maandhaga       created by the image from POSTGRES_DB (dev data)
--   maandhaga_test  integration tests (Flyway cleans and re-migrates it at the start of every test JVM)
--   maandhaga_run   spare database for live verification / smoke runs, never touched by the test suite
CREATE DATABASE maandhaga_test;
CREATE DATABASE maandhaga_run;

GRANT ALL PRIVILEGES ON DATABASE maandhaga_test TO CURRENT_USER;
GRANT ALL PRIVILEGES ON DATABASE maandhaga_run TO CURRENT_USER;
