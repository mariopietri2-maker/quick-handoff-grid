-- Fix: place_order_guards compared against 'rejected'/'refunded' which are
-- not values of order_status enum, so every place_order failed with
-- "invalid input value for enum order_status: rejected".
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
    AND status NOT IN ('delivered', 'cancelled');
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
