-- Applied to production 2026-12-20 (migrations live_chat_console_v2 and live_chat_console_v2_session_bound).
-- live_chat_conversations gains: last_order_id, needs_reply, waiting_since (bounded to the current session).
-- canned_replies replaced with Greek replies for store-delivered orders.
-- Full SQL is in the Supabase migration history.
SELECT 1;
