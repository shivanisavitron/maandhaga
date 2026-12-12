-- V700 (returns task): a return can have at most one refund that is not FAILED (never double-refund the same return).
-- The application serialises refund writes with the order row lock; this partial unique index is the last line of defence.
-- No new table here, so nothing to add for row level security (V800 covers the existing tables).
CREATE UNIQUE INDEX uq_refunds_one_active_per_return ON refunds (return_id)
    WHERE return_id IS NOT NULL AND status <> 'FAILED';
