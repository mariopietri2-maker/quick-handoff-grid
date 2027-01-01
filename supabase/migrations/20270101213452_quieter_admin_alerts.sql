-- "Open without orders" alert: once per store per business day (a night shift until 06:00 counts as the same day), not every hour.
CREATE OR REPLACE FUNCTION public.alert_open_stores_idle()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  rec RECORD;
  v_count integer := 0;
BEGIN
  FOR rec IN
    SELECT s.id, btrim(s.name) AS name
    FROM public.stores s
    WHERE s.status_override = 'open'
      AND (s.pause_until IS NULL OR s.pause_until < now())
      AND NOT EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.store_id = s.id
          AND o.created_at >= now() - interval '2 hours'
          AND o.status <> 'cancelled'
      )
  LOOP
    PERFORM public.enqueue_alert(
      p_event_type => 'store_idle_open',
      p_severity   => 'info',
      p_title      => 'Ανοιχτό κατάστημα χωρίς παραγγελίες',
      p_body       => rec.name || ' είναι ανοιχτό 2 ώρες χωρίς νέα παραγγελία',
      p_data       => jsonb_build_object('store_id', rec.id, 'store_name', rec.name),
      p_dedupe_key => 'store_idle:' || rec.id::text || ':' || to_char((now() AT TIME ZONE 'Europe/Athens') - interval '6 hours', 'YYYYMMDD')
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;

-- Driver-era job: closes treasury balances that are not used any more and always fails (needs a signed-in admin).
SELECT cron.alter_job(job_id := jobid, active := false) FROM cron.job WHERE jobname = 'auto-close-previous-month';
