-- Order-path health check, every 15 minutes. Alerts (alert_outbox → send-alerts)
-- when something that customers depend on silently breaks. The auto-dispatch
-- outage (401 on every cron run for 45 days) would have alerted within 30 minutes.
--
-- Checks:
--  1. scheduled jobs failing (cron.job_run_details)
--  2. background calls to edge functions failing (pg_net responses: 4xx/5xx/timeouts)
--  3. card orders stuck unpaid > 30 min (customer left in limbo)
--  4. paid card refunds stuck > 2 h
--  5. push notifications not delivered > 30 min
--  6. order path itself (order_ship_gate: place_order + guards present)

CREATE OR REPLACE FUNCTION public.system_health_check()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_problems text[] := ARRAY[]::text[];
  v_n int;
  v_detail text;
  v_gate jsonb;
BEGIN
  -- 1. Failed scheduled jobs (last 30 min)
  SELECT count(*), string_agg(DISTINCT j.jobname, ', ')
    INTO v_n, v_detail
    FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
   WHERE d.status = 'failed' AND d.start_time > now() - interval '30 minutes';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s failed scheduled job run(s): %s', v_n, v_detail));
  END IF;

  -- 2. Failed background HTTP calls to edge functions (last 30 min)
  SELECT count(*), string_agg(DISTINCT coalesce(status_code::text, 'timeout'), ',')
    INTO v_n, v_detail
    FROM net._http_response
   WHERE created > now() - interval '30 minutes'
     AND (status_code IS NULL OR status_code >= 400);
  IF v_n >= 3 THEN
    v_problems := array_append(v_problems, format('%s failed background calls (status %s)', v_n, v_detail));
  END IF;

  -- 3. Card orders unpaid for > 30 min
  SELECT count(*) INTO v_n FROM public.orders
   WHERE status = 'pending' AND payment_method = 'card'
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card order(s) unpaid > 30 min', v_n));
  END IF;

  -- 4. Card refunds not processed in 2 h
  SELECT count(*) INTO v_n FROM public.refunds
   WHERE refund_type = 'original_payment'
     AND status IN ('pending', 'processing')
     AND created_at < now() - interval '2 hours';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card refund(s) pending > 2 h', v_n));
  END IF;

  -- 5. Push notifications not delivered in 30 min
  SELECT count(*) INTO v_n FROM public.push_outbox
   WHERE sent_at IS NULL
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s push notification(s) undelivered > 30 min', v_n));
  END IF;

  -- 6. Order path (ignore "no open stores" — normal outside opening hours)
  BEGIN
    v_gate := public.order_ship_gate();
    SELECT string_agg(r, ', ') INTO v_detail
      FROM jsonb_array_elements_text(COALESCE(v_gate -> 'reasons', '[]'::jsonb)) r
     WHERE r <> 'no open stores';
    IF v_detail IS NOT NULL THEN
      v_problems := array_append(v_problems, 'order path: ' || v_detail);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_problems := array_append(v_problems, 'order path check crashed: ' || SQLERRM);
  END;

  IF cardinality(v_problems) > 0 THEN
    PERFORM public.enqueue_alert(
      'system_health',
      'error',
      'Fresh2GO: κάτι δεν λειτουργεί',
      array_to_string(v_problems, E'\n'),
      jsonb_build_object('problems', to_jsonb(v_problems)),
      -- one alert per problem set per hour
      'system_health:' || md5(array_to_string(v_problems, '|')) || ':' || to_char(now(), 'YYYYMMDDHH24'),
      'webhook'
    );
  END IF;

  RETURN jsonb_build_object('ok', cardinality(v_problems) = 0, 'problems', to_jsonb(v_problems), 'checked_at', now());
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.system_health_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_health_check() TO service_role;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'system-health-check-15m';
SELECT cron.schedule('system-health-check-15m', '*/15 * * * *', $$SELECT public.system_health_check();$$);
