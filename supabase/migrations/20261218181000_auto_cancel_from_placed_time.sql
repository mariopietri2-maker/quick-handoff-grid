-- auto_cancel_unaccepted_orders timed the 10-minute store window from created_at.
-- A card order paid at minute 9, or an unpaid card order switched to cash at
-- minute 12 (resolve-unpaid-order), reached the store already "expired" and was
-- cancelled within a minute. Time the window from when the order became 'placed'.

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS placed_at timestamptz;

UPDATE public.orders SET placed_at = created_at
WHERE placed_at IS NULL AND status <> 'pending';

CREATE OR REPLACE FUNCTION public.stamp_order_placed_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'placed'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'placed') THEN
    NEW.placed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_order_placed_at ON public.orders;
CREATE TRIGGER trg_stamp_order_placed_at
  BEFORE INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.stamp_order_placed_at();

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
    SELECT id
    FROM public.orders
    WHERE status = 'placed'
      AND COALESCE(placed_at, created_at) < now() - interval '10 minutes'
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
$function$;

REVOKE EXECUTE ON FUNCTION public.auto_cancel_unaccepted_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_cancel_unaccepted_orders() TO service_role;
