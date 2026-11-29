-- Auto-cancel card and cash orders that stay in 'placed' for more than 10 minutes
-- without being accepted by the store. Refunds are handled by the cancel trigger.

CREATE OR REPLACE FUNCTION public.auto_cancel_unaccepted_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT id
    FROM public.orders
    WHERE status = 'placed'
      AND created_at < now() - interval '10 minutes'
      AND driver_id IS NULL
    ORDER BY created_at
    LIMIT 50
  LOOP
    UPDATE public.orders
    SET status = 'cancelled',
        notes = COALESCE(notes || E'\n', '') || 'Αυτόματη ακύρωση: το κατάστημα δεν αποδέχτηκε εντός 10 λεπτών',
        updated_at = now()
    WHERE id = rec.id
      AND status = 'placed';
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_cancel_unaccepted_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auto_cancel_unaccepted_orders() TO service_role;

-- Schedule every minute
DO $$
BEGIN
  PERFORM cron.unschedule('auto-cancel-unaccepted-1m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'auto-cancel-unaccepted-1m',
  '* * * * *',
  $$ SELECT public.auto_cancel_unaccepted_orders(); $$
);
