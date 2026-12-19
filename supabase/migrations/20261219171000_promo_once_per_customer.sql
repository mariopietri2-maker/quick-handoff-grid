-- Promo codes that each customer may use only once (e.g. WELCOME).
alter table public.promo_codes add column if not exists once_per_customer boolean not null default false;
update public.promo_codes set once_per_customer = true where lower(code) = 'welcome';

CREATE OR REPLACE FUNCTION public._apply_stacked_promos(p_codes text, p_subtotal numeric, p_store_id uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_part text;
  v_promo record;
  v_discount numeric := 0;
  v_extra numeric;
  v_remaining numeric;
  v_free boolean := false;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_first uuid := NULL;
BEGIN
  FOREACH v_part IN ARRAY string_to_array(p_codes, '|') LOOP
    v_part := btrim(v_part);
    IF v_part IS NULL OR length(v_part) = 0 THEN
      CONTINUE;
    END IF;
    SELECT * INTO v_promo FROM public.promo_codes
      WHERE lower(code) = lower(v_part) AND is_active = true
        AND (expires_at IS NULL OR expires_at > now())
        AND (max_uses IS NULL OR current_uses < max_uses)
        AND (store_id IS NULL OR store_id = p_store_id)
        AND min_order_amount <= p_subtotal
        AND (owner_user_id IS NULL OR owner_user_id = p_user)
      FOR UPDATE
      LIMIT 1;
    IF FOUND THEN
      -- Once per customer: any earlier order with this code counts, except
      -- cancelled orders and unpaid card orders still 'pending'.
      IF COALESCE(v_promo.once_per_customer, false) AND p_user IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.orders o
         WHERE o.customer_id = p_user
           AND o.status NOT IN ('cancelled', 'pending')
           AND o.promo_code IS NOT NULL
           AND lower(v_promo.code) = ANY (
             SELECT lower(btrim(x)) FROM unnest(string_to_array(o.promo_code, '|')) x
           )
      ) THEN
        RAISE EXCEPTION 'Έχεις ήδη χρησιμοποιήσει τον κωδικό %. Ισχύει μία φορά ανά πελάτη.', upper(v_promo.code);
      END IF;

      v_remaining := GREATEST(0, p_subtotal - v_discount);
      IF v_promo.discount_type::text = 'percentage' THEN
        v_extra := LEAST(v_remaining, v_remaining * (v_promo.discount_value / 100.0));
      ELSE
        v_extra := LEAST(v_remaining, v_promo.discount_value);
      END IF;
      v_discount := v_discount + COALESCE(v_extra, 0);
      IF COALESCE(v_promo.free_delivery, false) THEN
        v_free := true;
      END IF;
      v_ids := array_append(v_ids, v_promo.id);
      IF v_first IS NULL THEN
        v_first := v_promo.id;
      END IF;
    END IF;
  END LOOP;
  PERFORM set_config('app.promo_discount', v_discount::text, true);
  PERFORM set_config('app.promo_free_delivery', v_free::text, true);
  PERFORM set_config('app.promo_id', COALESCE(v_first::text, ''), true);
  PERFORM set_config('app.promo_ids', array_to_string(v_ids, ','), true);
END;
$function$;
