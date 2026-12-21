-- Applied to production 2026-12-22 (migration admin_app_alerts_status_log_chat_fix).
-- push_alert_to_admins (AFTER INSERT on alert_outbox): owner-priority alerts (new orders, support, problems,
--   daily summary, store applications, error/critical) also become customer-app pushes for every admin
--   (push_outbox, data.type = admin_alert). Free ntfy hit its shared daily quota from ~18 Dec.
-- store_status_log + trg_log_store_status_change: every status_override / auto_close_at change (who/system).
-- live_chat_conversations: needs_reply / waiting_since are false/null when the latest session is closed.
-- cron send-push-2m schedule changed from every 5 minutes to every minute.
SELECT 1;
