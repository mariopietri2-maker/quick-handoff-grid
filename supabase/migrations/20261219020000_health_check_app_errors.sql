-- Website errors (admin, store, checkout) are now reported to app_errors, and no
-- admin screen lists that table. The health check now raises one alert per hour in
-- Admin → Προβλήματα when new unexpected errors appear (customer-cancelled payment
-- sheets, switched-off menu items and the Play reviewer account are skipped).

CREATE OR REPLACE FUNCTION public.system_health_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_problems text[] := ARRAY[]::text[];
  v_warnings text[] := ARRAY[]::text[];
  v_n int;
  v_detail text;
  v_gate jsonb;
BEGIN
  SELECT count(*), string_agg(DISTINCT j.jobname, ', ')
    INTO v_n, v_detail
    FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
   WHERE d.status = 'failed' AND d.start_time > now() - interval '30 minutes';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s failed scheduled job run(s): %s', v_n, v_detail));
  END IF;

  SELECT count(*) INTO v_n FROM net._http_response
   WHERE created > now() - interval '30 minutes' AND status_code IN (401, 403);
  IF v_n >= 2 THEN
    v_problems := array_append(v_problems, format('%s background calls rejected (401/403) — check function auth', v_n));
  END IF;

  SELECT count(*) INTO v_n FROM net._http_response
   WHERE created > now() - interval '30 minutes'
     AND (status_code IS NULL OR status_code >= 500);
  IF v_n >= 8 THEN
    v_problems := array_append(v_problems, format('%s background calls failed with 5xx/timeout', v_n));
  END IF;

  SELECT count(*) INTO v_n FROM public.orders
   WHERE status = 'pending' AND payment_method = 'card'
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card order(s) unpaid > 30 min', v_n));
  END IF;

  SELECT count(*) INTO v_n FROM public.refunds
   WHERE refund_type = 'original_payment'
     AND status IN ('pending', 'processing')
     AND created_at < now() - interval '2 hours';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s card refund(s) pending > 2 h', v_n));
  END IF;

  SELECT count(*) INTO v_n FROM public.push_outbox
   WHERE sent_at IS NULL
     AND created_at < now() - interval '30 minutes'
     AND created_at > now() - interval '1 day'
     AND COALESCE(error, '') <> 'no_tokens';
  IF v_n > 0 THEN
    v_problems := array_append(v_problems, format('%s push notification(s) undelivered > 30 min', v_n));
  END IF;

  -- Known setup gap, not an outage: warn once a day.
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
    v_warnings := array_append(v_warnings,
      format('Δεν λαμβάνουν ειδοποιήσεις νέας παραγγελίας: %s — ο ιδιοκτήτης ανοίγει τη σελίδα καταστήματος και πατά «Ενεργοποίηση ειδοποιήσεων»', v_detail));
  END IF;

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

  -- New app errors (native app + website) since the last check, minus expected ones.
  SELECT count(*), string_agg(format('%s ×%s (%s)', m, c, a), '; ')
    INTO v_n, v_detail
    FROM (
      SELECT e.app a, left(e.message || COALESCE(': ' || split_part(e.context, ' order=', 1), ''), 90) m, count(*) c
        FROM public.app_errors e
       WHERE e.created_at > now() - interval '15 minutes'
         AND e.resolved_at IS NULL
         AND COALESCE(e.context, '') NOT ILIKE '%ακυρώθηκε%'
         AND COALESCE(e.context, '') NOT ILIKE '%canceled%'
         AND COALESCE(e.context, '') NOT ILIKE 'Menu item unavailable%'
         AND COALESCE(e.context, '') NOT ILIKE 'Review tester%'
       GROUP BY 1, 2
       ORDER BY 3 DESC
       LIMIT 5
    ) x;
  IF v_n > 0 THEN
    PERFORM public.enqueue_alert(
      'app_errors', 'warn', 'Fresh2GO: σφάλματα στις εφαρμογές',
      v_detail,
      jsonb_build_object('window', '15m'),
      'app_errors:' || to_char(now(), 'YYYYMMDDHH24'),
      'webhook'
    );
  END IF;

  -- Real failures: alert, at most once per hour per identical problem set.
  IF cardinality(v_problems) > 0 THEN
    PERFORM public.enqueue_alert(
      'system_health', 'error', 'Fresh2GO: κάτι δεν λειτουργεί',
      array_to_string(v_problems, E'\n'),
      jsonb_build_object('problems', to_jsonb(v_problems)),
      'system_health:' || md5(array_to_string(v_problems, '|')) || ':' || to_char(now(), 'YYYYMMDDHH24'),
      'webhook'
    );
  END IF;
  -- Setup warnings: once per day.
  IF cardinality(v_warnings) > 0 THEN
    PERFORM public.enqueue_alert(
      'system_health_warning', 'warn', 'Fresh2GO: ρύθμιση που λείπει',
      array_to_string(v_warnings, E'\n'),
      jsonb_build_object('warnings', to_jsonb(v_warnings)),
      'system_health_warn:' || md5(array_to_string(v_warnings, '|')) || ':' || to_char(now(), 'YYYYMMDD'),
      'webhook'
    );
  END IF;

  RETURN jsonb_build_object('ok', cardinality(v_problems) = 0, 'problems', to_jsonb(v_problems),
                            'warnings', to_jsonb(v_warnings), 'checked_at', now());
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.system_health_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_health_check() TO service_role;
