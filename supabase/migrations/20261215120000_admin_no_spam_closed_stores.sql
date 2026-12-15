-- Stop admin alert spam from stores that are effectively closed.
-- alert_open_stores_ignoring_orders previously only checked status_override='open',
-- so schedule-closed / paused stores still generated hourly webhook noise.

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
    SELECT s.id, s.name, o.id AS order_id
    FROM public.stores s
    JOIN public.orders o ON o.store_id = s.id
    WHERE COALESCE(s.is_active, true)
      AND s.status_override IN ('open', 'force_open')
      AND (s.pause_until IS NULL OR s.pause_until < now())
      AND public.is_store_open_now(s.id)
      AND o.status = 'placed'
      AND o.created_at < now() - interval '12 minutes'
      AND o.created_at > now() - interval '6 hours'
  LOOP
    PERFORM public.enqueue_alert(
      p_event_type => 'store_ignoring_orders',
      p_severity   => 'warn',
      p_title      => 'Κατάστημα ανοιχτό χωρίς αποδοχή',
      p_body       => rec.name || ' έχει παραγγελία σε placed > 12 λεπτά (#' || left(rec.order_id::text, 8) || ')',
      p_data       => jsonb_build_object(
        'store_id', rec.id,
        'store_name', rec.name,
        'order_id', rec.order_id
      ),
      -- Once per order (not every hour) so admin is not spammed overnight.
      p_dedupe_key => 'store_ignoring_order:' || rec.order_id::text
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.alert_open_stores_ignoring_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.alert_open_stores_ignoring_orders() TO service_role;

-- Stuck-order watchdog: skip stores that are not open now.
CREATE OR REPLACE FUNCTION public.watchdog_check_stuck_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  v_count integer := 0;
  v_severity text;
  v_threshold interval;
BEGIN
  FOR rec IN
    SELECT o.id, o.status, o.store_id,
           EXTRACT(EPOCH FROM (now() - o.updated_at))::integer AS age_seconds
      FROM public.orders o
     WHERE o.status IN ('placed', 'accepted', 'preparing', 'picked_up')
       AND o.updated_at < now() - interval '15 minutes'
       AND o.updated_at > now() - interval '24 hours'
  LOOP
    -- No stuck alerts while store is closed (outside hours / override closed / paused).
    IF rec.status IN ('placed', 'accepted', 'preparing')
       AND NOT public.is_store_open_now(rec.store_id) THEN
      CONTINUE;
    END IF;

    v_threshold := CASE rec.status
      WHEN 'placed' THEN interval '15 minutes'
      WHEN 'accepted' THEN interval '60 minutes'
      WHEN 'preparing' THEN interval '30 minutes'
      WHEN 'picked_up' THEN interval '40 minutes'
      ELSE interval '15 minutes'
    END;

    IF (now() - (SELECT updated_at FROM public.orders WHERE id = rec.id)) < v_threshold THEN
      CONTINUE;
    END IF;

    v_severity := CASE WHEN rec.status = 'placed' THEN 'critical' ELSE 'warn' END;

    PERFORM public.enqueue_alert(
      p_event_type => 'stuck_order',
      p_severity   => v_severity,
      p_title      => 'Stuck order ' || left(rec.id::text, 8),
      p_body       => 'Order is stuck in status ' || rec.status || ' for '
                      || (rec.age_seconds / 60)::text || ' min',
      p_data       => jsonb_build_object(
        'order_id', rec.id,
        'status', rec.status,
        'store_id', rec.store_id,
        'age_seconds', rec.age_seconds
      ),
      p_dedupe_key => 'stuck_order:' || rec.id::text || ':' || rec.status
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.watchdog_check_stuck_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.watchdog_check_stuck_orders() TO service_role;
