-- 1) Store-delivered orders: the store owner may move ready -> picked_up -> delivered
--    (or ready -> delivered directly). Only for stores with fulfilment_mode = 'store'.
DO $$
DECLARE d text; anchor text := $a$       OR (v_old = 'ready' AND v_new = 'cancelled') THEN$a$;
BEGIN
  d := pg_get_functiondef('public.enforce_order_lifecycle'::regproc);
  IF position('store_self_delivery' in d) > 0 THEN RETURN; END IF;
  IF position(anchor in d) = 0 THEN RAISE EXCEPTION 'anchor not found in enforce_order_lifecycle'; END IF;
  d := replace(d, anchor,
    $n$       OR (v_old = 'ready' AND v_new = 'cancelled')
       -- store_self_delivery: the store delivers its own orders
       OR (v_old = 'ready' AND v_new IN ('picked_up', 'delivered')
           AND EXISTS (SELECT 1 FROM public.stores s2 WHERE s2.id = NEW.store_id AND s2.fulfilment_mode = 'store'))
       OR (v_old = 'picked_up' AND v_new = 'delivered'
           AND EXISTS (SELECT 1 FROM public.stores s2 WHERE s2.id = NEW.store_id AND s2.fulfilment_mode = 'store')) THEN$n$);
  EXECUTE d;
END $$;

-- 2) Customer push texts: no drivers any more, the store delivers.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.enqueue_customer_status_push'::regproc);
  d := replace(d, $a$body := 'Έτοιμη — αναμένει τον οδηγό.';$a$, $a$body := 'Η παραγγελία σου είναι έτοιμη και φεύγει σύντομα.';$a$);
  d := replace(d, $a$title := 'Έτοιμη για παραλαβή';$a$, $a$title := 'Έτοιμη';$a$);
  d := replace(d, $a$title := 'Ο οδηγός έρχεται!';$a$, $a$title := 'Έρχεται!';$a$);
  d := replace(d, $a$body := 'Ο οδηγός παρέλαβε την παραγγελία και είναι καθ’ οδόν προς εσένα.';$a$, $a$body := 'Η παραγγελία σου είναι καθ’ οδόν προς εσένα.';$a$);
  EXECUTE d;
END $$;

-- 3) Stop the nightly job that deleted delivered/cancelled orders older than 30 days
--    (order, invoice and ΑΑΔΕ records must be kept). Also pause driver-era jobs.
--    Paused, not deleted: cron.alter_job(..., active := true) brings any of them back.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT jobid FROM cron.job WHERE jobname IN (
    'prune-old-terminal-orders-nightly',
    'auto-dispatch-2m',
    'auto_adjust_pricing_by_driver_scarcity',
    'detect_and_surge_peak_hours',
    'cleanup-stale-dispatch-every-minute',
    'ops-assistant-daily'
  ) LOOP
    PERFORM cron.alter_job(r.jobid, active := false);
  END LOOP;
END $$;

-- 4) Loyalty points on delivery referenced a non-existent orders.delivered_at column,
--    which made every delivery fail while loyalty is on. It was also attached twice.
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.award_loyalty_points'::regproc);
  d := replace(d, 'COALESCE(NEW.delivered_at, NEW.updated_at, now())', 'COALESCE(NEW.updated_at, now())');
  EXECUTE d;
END $$;
DROP TRIGGER IF EXISTS award_points_on_delivery ON public.orders;
