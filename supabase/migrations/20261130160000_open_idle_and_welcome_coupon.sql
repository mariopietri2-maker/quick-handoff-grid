-- Alert if a store has been open 2 hours with zero orders today.
-- Welcome coupon: 2€ off first order (code WELCOME2).

CREATE OR REPLACE FUNCTION public.alert_open_stores_idle()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  v_count integer := 0;
BEGIN
  FOR rec IN
    SELECT s.id, s.name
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
      p_dedupe_key => 'store_idle:' || rec.id::text || ':' || to_char(now(), 'YYYYMMDDHH24')
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_open_stores_idle() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.alert_open_stores_idle() TO service_role;

DO $$
BEGIN
  PERFORM cron.unschedule('alert-open-stores-idle-30m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'alert-open-stores-idle-30m',
  '*/30 * * * *',
  $$ SELECT public.alert_open_stores_idle(); $$
);

INSERT INTO public.promo_codes (code, discount_type, discount_value, min_order_amount, is_active)
SELECT 'WELCOME2', 'fixed', 2, 5, true
WHERE NOT EXISTS (SELECT 1 FROM public.promo_codes WHERE lower(code) = 'welcome2');
