-- Security: internal SECURITY DEFINER functions were executable by anyone through
-- /rest/v1/rpc (anon + authenticated) and have no caller check inside. Examples:
--   apply_store_menu_price_multiplier  → change any store's menu prices
--   complete_card_refund               → mark refunds succeeded/failed, send pushes
--   claim_push_outbox / claim_alert_outbox / claim_pending_card_refunds → swallow work
--   auto_adjust_pricing_by_driver_scarcity / detect_and_surge_peak_hours → trigger surges
-- They are only called by pg_cron (postgres), other SECURITY DEFINER functions and
-- service-role edge functions — verified no client, invoker function, RLS policy or
-- view depends on them. Lock them to service_role.

DO $$
DECLARE
  r record;
  internal text[] := ARRAY[
    '_apply_stacked_promos', 'alert_open_stores_idle', 'alert_open_stores_ignoring_orders',
    'api_claim_outbox', 'api_complete_outbox', 'api_ingest_external_order', 'api_log_sync',
    'apply_store_menu_price_multiplier', 'auto_adjust_pricing_by_driver_scarcity',
    'auto_cancel_unaccepted_orders', 'claim_alert_outbox', 'claim_pending_card_refunds',
    'claim_push_outbox', 'cleanup_stale_cached_addresses', 'cleanup_stale_route_cache',
    'complete_alert_send', 'complete_card_refund', 'daily_order_summary_alert',
    'daily_store_notify_check', 'detect_and_surge_peak_hours', 'driver_demand_pressure',
    'get_ops_alerts', 'notify_store_call_drivers', 'order_ship_gate', 'place_order_guards',
    'prune_old_store_calls', 'request_send_push_drain', 'watchdog_check_stuck_orders'
  ];
  -- Used by signed-in app users, but must not be callable without signing in.
  signed_in_only text[] := ARRAY[
    'admin_list_call_roles', 'admin_order_health',
    'remember_address_geocode', 'remember_route_distance'
  ];
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = ANY (internal)
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;

  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = ANY (signed_in_only)
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', r.sig);
  END LOOP;
END;
$$;
