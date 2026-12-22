-- Applied to production 2026-12-22 (migration admin_alerts_panel_only_push_queue_fix).
-- Owner decision: admin alerts show only in the admin panel (alert_outbox), never as app pushes.
--   Dropped trg_push_alert_to_admins and push_alert_to_admins(). Do not re-add.
-- skip_driver_reset_without_app (BEFORE INSERT on push_outbox): no driver-app reset code without a driver app.
-- claim_push_outbox: messages with no phone are skipped 2 minutes after creation (the every-minute cron kept
--   restarting the old wait), and the queue is per user AND app, so one app cannot block another.
SELECT 1;
