-- 1) Spread cron jobs that call edge functions. Several fired together at :00 and
--    the edge runtime answered 503 / timed out. Also run refunds and alerts every
--    15 min as their job names always claimed (they were hourly).
SELECT cron.alter_job(jobid, schedule := '7,22,37,52 * * * *') FROM cron.job WHERE jobname = 'process-refunds-15m';
SELECT cron.alter_job(jobid, schedule := '4,19,34,49 * * * *') FROM cron.job WHERE jobname = 'send-alerts-15m';
SELECT cron.alter_job(jobid, schedule := '2-59/5 * * * *')     FROM cron.job WHERE jobname = 'send-push-2m';

-- 2) Health check: alert on configuration failures (any repeated 401/403 — like the
--    45-day auto-dispatch outage), not on one-off 503/timeout overloads; and alert
--    when an open store can't receive new-order notifications.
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
  -- Failed scheduled jobs (30 min)
  SELECT count(*), string_agg(DISTINCT j.jobname, ', ')
    INTO v_n, v_detail
    FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
   WHERE d.status = 'failed' AND d.start_time > now() - interval '30 minutes';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s failed scheduled job run(s): %s', v_n, v_detail));
  END IF;

  -- Background calls rejected as unauthorized/forbidden = broken config (30 min)
  SELECT count(*) INTO v_n FROM net._http_response
   WHERE created > now() - interval '30 minutes' AND status_code IN (401, 403);
  IF v_n >= 2 THEN
    v_problems := array_append(v_problems, format('%s background calls rejected (401/403) — check function auth', v_n));
  END IF;

  -- Sustained server errors / timeouts (a few one-offs are normal) (30 min)
  SELECT count(*) INTO v_n FROM net._http_response
   WHERE created > now() - interval '30 minutes'
     AND (status_code IS NULL OR status_code >= 500);
  IF v_n >= 8 THEN
    v_problems := array_append(v_problems, format('%s background calls failed with 5xx/timeout', v_n));
  END IF;

  -- Card orders unpaid > 30 min (today)
  SELECT count(*) INTO v_n FROM public.orders
   WHERE status = 'pending' AND payment_method = 'card'
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card order(s) unpaid > 30 min', v_n));
  END IF;

  -- Card refunds not processed in 2 h
  SELECT count(*) INTO v_n FROM public.refunds
   WHERE refund_type = 'original_payment'
     AND status IN ('pending', 'processing')
     AND created_at < now() - interval '2 hours';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card refund(s) pending > 2 h', v_n));
  END IF;

  -- Pushes undelivered > 30 min (today)
  SELECT count(*) INTO v_n FROM public.push_outbox
   WHERE sent_at IS NULL
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s push notification(s) undelivered > 30 min', v_n));
  END IF;

  -- Open stores whose owner has no notification token refreshed in 30 days
  SELECT count(*), string_agg(trim(s.name), ', ')
    INTO v_n, v_detail
    FROM public.stores s
   WHERE COALESCE(s.is_active, true)
     AND s.status_override IS DISTINCT FROM 'closed'
     AND public.is_store_open_now(s.id)
     AND NOT EXISTS (
       SELECT 1 FROM public.push_tokens t
        WHERE t.user_id = s.owner_id
          AND COALESCE(t.updated_at, t.created_at) > now() - interval '30 days'
     );
  IF v_n > 0 THEN
    v_problems := array_append(v_problems,
      format('open store(s) can''t get new-order notifications (no recent push token): %s — owner must open the store app and allow notifications', v_detail));
  END IF;

  -- Order path (ignore "no open stores": normal outside opening hours)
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
      'system_health:' || md5(array_to_string(v_problems, '|')) || ':' || to_char(now(), 'YYYYMMDDHH24'),
      'webhook'
    );
  END IF;

  RETURN jsonb_build_object('ok', cardinality(v_problems) = 0, 'problems', to_jsonb(v_problems), 'checked_at', now());
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.system_health_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_health_check() TO service_role;
