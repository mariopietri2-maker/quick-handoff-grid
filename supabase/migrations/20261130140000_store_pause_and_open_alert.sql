-- Store pause (15/30/60 min) without full close, and alert if open store ignores orders.

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS pause_until timestamptz;

CREATE OR REPLACE FUNCTION public.alert_open_stores_ignoring_orders()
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
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.store_id = s.id
          AND o.status = 'placed'
          AND o.created_at < now() - interval '10 minutes'
      )
  LOOP
    PERFORM public.enqueue_alert(
      p_event_type => 'store_ignoring_orders',
      p_severity   => 'warn',
      p_title      => 'Κατάστημα ανοιχτό χωρίς αποδοχή',
      p_body       => rec.name || ' είναι ανοιχτό και έχει παραγγελία σε placed > 10 λεπτά',
      p_data       => jsonb_build_object('store_id', rec.id, 'store_name', rec.name),
      p_dedupe_key => 'store_ignoring:' || rec.id::text || ':' || to_char(now(), 'YYYYMMDDHH24')
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_open_stores_ignoring_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.alert_open_stores_ignoring_orders() TO service_role;

DO $$
BEGIN
  PERFORM cron.unschedule('alert-open-stores-ignoring-5m');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'alert-open-stores-ignoring-5m',
  '*/5 * * * *',
  $$ SELECT public.alert_open_stores_ignoring_orders(); $$
);

CREATE OR REPLACE VIEW public.stores_public AS
 SELECT id, owner_id, name, address, latitude, longitude, image_url, cover_image_url,
        tagline, promo_badge, highlight_color, is_active, busy_mode, prep_buffer_minutes,
        opening_hours, holiday_dates, promotion_status, promotion_starts_at, promotion_ends_at,
        covers_delivery_fee, delivery_fee, delivery_free_min, min_order_amount, fulfilment_mode,
        created_at, updated_at, status_override, pause_until
   FROM stores
  WHERE is_active = true AND suspended_at IS NULL;

