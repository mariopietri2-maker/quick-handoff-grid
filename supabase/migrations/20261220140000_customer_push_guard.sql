-- Applied to production 2026-12-20 (migration customer_push_guard).
-- complete_card_refund: failure -> owner alert (card_refund_failed) instead of a customer push; success text says 5–10 business days.
-- guard_customer_push (BEFORE INSERT on push_outbox, app = customer):
--   password-reset code pushes: max 1 per 10 min and 3 per 24 h per person;
--   identical title+body to the same person within 2 minutes is dropped.
-- Full SQL is in the Supabase migration history.
SELECT 1;
