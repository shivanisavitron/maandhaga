-- V500 (orders task): optional Idempotency-Key of POST /checkout, per user.
-- A double submit with the same key returns the order that the first request created instead of a second one.
-- The column is deliberately not mapped on the Order entity (schema task owns it); it is read and written with
-- native queries by OrderIdempotencyRepository. No new table, so no RLS statement is needed (orders already has it).

ALTER TABLE orders ADD COLUMN idempotency_key VARCHAR(100) NULL;

CREATE UNIQUE INDEX uq_orders_user_idempotency_key
    ON orders (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
