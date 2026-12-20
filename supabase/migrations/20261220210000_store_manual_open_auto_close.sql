-- Applied to production 2026-12-20 (migration store_manual_open_auto_close).
-- Stores open only when the owner taps Open (status_override='open'); NULL ("follow schedule") no longer opens.
-- stores.auto_close_at = next_store_close(opening_hours, now()) set by trg_set_store_auto_close when opened
--   (late open / day off: closes 3 hours later).
-- cron close-stores-at-closing-time (every minute) → close_stores_at_closing_time() sets status_override='closed'.
-- is_store_open_now: open/force_open, not paused, before auto_close_at. is_store_open_at: open now and ≤ close − 10 min.
SELECT 1;
