-- Server-side guards on place_order:
-- 1) Only one active order per customer
-- 2) Minimum order applies to the final total after discount
CREATE OR REPLACE FUNCTION public.place_order_guards(
  p_user uuid,
  p_store_id uuid,
  p_final_total numeric
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min numeric;
  v_active int;
BEGIN
  SELECT count(*) INTO v_active
  FROM public.orders
  WHERE customer_id = p_user
    AND status NOT IN ('delivered', 'cancelled', 'rejected', 'refunded');
  IF v_active > 0 THEN
    RAISE EXCEPTION 'Έχεις ήδη μία ενεργή παραγγελία. Ολοκλήρωσέ την πριν παραγγείλεις ξανά.';
  END IF;

  SELECT COALESCE(min_order_amount, 0) INTO v_min
  FROM public.stores WHERE id = p_store_id;
  IF v_min > 0 AND p_final_total < v_min THEN
    RAISE EXCEPTION 'Ελάχιστη παραγγελία €% — πρόσθεσε ακόμα €%',
      to_char(v_min, 'FM999990.00'),
      to_char(v_min - p_final_total, 'FM999990.00');
  END IF;
END;
$$;

-- Patch is applied by calling the guard from place_order.
-- We re-create place_order by wrapping the existing body is not practical here;
-- instead we add a trigger that rejects the insert if guards fail.
CREATE OR REPLACE FUNCTION public.orders_place_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.place_order_guards(NEW.customer_id, NEW.store_id, NEW.total_amount);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_place_guard ON public.orders;
CREATE TRIGGER trg_orders_place_guard
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_place_guard();
