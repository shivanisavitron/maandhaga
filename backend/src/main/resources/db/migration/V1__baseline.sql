-- V1: baseline (PostgreSQL 16 / Supabase).
-- Shared trigger function that replaces MySQL's ON UPDATE CURRENT_TIMESTAMP: every table has
--   CREATE TRIGGER trg_<table>_updated_at BEFORE UPDATE ON <table> FOR EACH ROW EXECUTE FUNCTION set_updated_at();
-- It only touches updated_at when the statement did not set it explicitly, so values written by JPA auditing
-- (Instant.now()) are kept, while plain SQL updates (admin scripts, tests) still bump the timestamp.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
        NEW.updated_at := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;
