-- Applied to production 2026-12-22 (migrations customer_push_only_orders_and_support + customer_push_guard_safe_log).
-- guard_customer_push (BEFORE INSERT on push_outbox, app = customer) now only lets through:
--   order_status / order_edit / order_cancelled  → only for that customer's own order (data.order_id)
--   refund                                      → only for a refund of that customer's own order
--   support_reply                               → only if the customer has written in support chat
--   password_reset                              → the customer asked for it (max 1 / 10 min, 3 / day)
--   admin_alert                                 → only to admin accounts
-- Anything else is dropped and logged in app_errors (message customer_push_blocked); logging never fails the action.
-- complete_referral_reward no longer sends a push (the €3 code shows in the account).
SELECT 1;
