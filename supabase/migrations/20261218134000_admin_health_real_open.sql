-- Count stores that are actually open now (schedule), not just status_override = open.
CREATE OR REPLACE FUNCTION public.admin_order_health()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_last timestamptz;
  v_open int;
  v_closed int;
  v_guards text;
  v_recent jsonb;
BEGIN
  SELECT max(created_at) INTO v_last FROM orders;
  SELECT count(*) INTO v_open
  FROM stores
  WHERE COALESCE(is_active, true)
    AND public.is_store_open_now(id);
  SELECT count(*) INTO v_closed
  FROM stores
  WHERE COALESCE(is_active, true)
    AND NOT public.is_store_open_now(id);
  SELECT prosrc INTO v_guards FROM pg_proc WHERE proname = 'place_order_guards' LIMIT 1;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'message', message,
    'created_at', created_at,
    'app', app
  ) ORDER BY created_at DESC), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT message, created_at, app FROM app_errors
    WHERE created_at > now() - interval '24 hours'
    ORDER BY created_at DESC LIMIT 8
  ) e;
  RETURN jsonb_build_object(
    'last_order_at', v_last,
    'stores_open', v_open,
    'stores_forced_closed', v_closed,
    'guards_ok', v_guards IS NOT NULL AND position('rejected' in v_guards) = 0,
    'can_place', v_open > 0,
    'recent_errors', v_recent
  );
END;
$fn$;
