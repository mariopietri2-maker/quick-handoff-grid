-- Applied in production: an order the store hasn't accepted after 30 rings
-- (store app rings every 2.8s → ~84s) is cancelled automatically; card orders are
-- refunded by the cancel trigger. The check runs every 20 seconds.
CREATE OR REPLACE FUNCTION public.auto_cancel_unaccepted_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer := 0;
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT id FROM public.orders
    WHERE status = 'placed'
      AND COALESCE(placed_at, created_at) < now() - interval '84 seconds'
      AND driver_id IS NULL
    ORDER BY created_at
    LIMIT 50
  LOOP
    UPDATE public.orders
    SET status = 'cancelled',
        notes = COALESCE(notes || E'\n', '') || 'Αυτόματη ακύρωση: το κατάστημα δεν αποδέχτηκε μετά από 30 ειδοποιήσεις',
        updated_at = now()
    WHERE id = rec.id AND status = 'placed';
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;
SELECT cron.alter_job(job_id := jobid, schedule := '20 seconds') FROM cron.job WHERE jobname = 'auto-cancel-unaccepted-1m';
