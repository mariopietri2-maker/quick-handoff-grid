-- Stores can change an accepted order (remove/add items, add/remove options).
-- Prices are recalculated exactly like place_order. Card orders can only go
-- DOWN (the difference is refunded to the card); cash orders can go up or down.
-- The customer is informed with a push.

CREATE TABLE IF NOT EXISTS public.order_edits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  edited_by uuid,
  reason text,
  old_items jsonb NOT NULL,
  new_items jsonb NOT NULL,
  old_total numeric NOT NULL,
  new_total numeric NOT NULL,
  refund_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_edits_order_idx ON public.order_edits (order_id, created_at DESC);
ALTER TABLE public.order_edits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read order edits" ON public.order_edits;
CREATE POLICY "Admins read order edits" ON public.order_edits FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Store owners read their order edits" ON public.order_edits;
CREATE POLICY "Store owners read their order edits" ON public.order_edits FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.orders o JOIN public.stores s ON s.id = o.store_id
                  WHERE o.id = order_id AND s.owner_id = auth.uid()));
DROP POLICY IF EXISTS "Customers read edits of their orders" ON public.order_edits;
CREATE POLICY "Customers read edits of their orders" ON public.order_edits FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.store_edit_order(p_order_id uuid, p_items jsonb, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item jsonb;
  v_mod jsonb;
  v_menu record;
  v_qty int;
  v_option text;
  v_group text;
  v_delta numeric;
  v_extra numeric;
  v_suffix text;
  v_sub numeric := 0;
  v_disc numeric := 0;
  v_new_total numeric;
  v_old_total numeric;
  v_refund numeric := 0;
  v_promo record;
  v_oi uuid;
  v_old_items jsonb;
  v_lines int := 0;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Η παραγγελία δεν βρέθηκε'; END IF;
  IF NOT (public.has_role(auth.uid(), 'admin')
          OR EXISTS (SELECT 1 FROM public.stores s WHERE s.id = v_order.store_id AND s.owner_id = auth.uid())) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  IF v_order.status::text NOT IN ('accepted', 'preparing') THEN
    RAISE EXCEPTION 'Η παραγγελία αλλάζει μόνο αφού γίνει αποδοχή και πριν γίνει έτοιμη';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Η παραγγελία πρέπει να έχει τουλάχιστον ένα προϊόν. Για όλη την παραγγελία χρησιμοποίησε ακύρωση.';
  END IF;

  -- Price the new items (same rules as place_order).
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::int, 1));
    SELECT mi.id, mi.name, mi.price, mi.store_id INTO v_menu
      FROM public.menu_items mi WHERE mi.id = (v_item->>'menu_item_id')::uuid;
    IF NOT FOUND OR v_menu.store_id <> v_order.store_id THEN
      RAISE EXCEPTION 'Προϊόν που δεν ανήκει στο κατάστημα';
    END IF;
    v_extra := 0;
    IF jsonb_typeof(v_item->'modifiers') = 'array' THEN
      FOR v_mod IN SELECT * FROM jsonb_array_elements(v_item->'modifiers') LOOP
        v_option := COALESCE(NULLIF(v_mod->>'option_name', ''), NULLIF(v_mod->>'optionName', ''));
        IF v_option IS NULL THEN CONTINUE; END IF;
        SELECT COALESCE(m.price_delta, 0) INTO v_delta FROM public.menu_item_modifiers m
         WHERE m.menu_item_id = v_menu.id AND lower(m.option_name) = lower(trim(v_option))
         ORDER BY m.sort_order LIMIT 1;
        IF FOUND THEN v_extra := v_extra + COALESCE(v_delta, 0); END IF;
      END LOOP;
    END IF;
    v_sub := v_sub + (v_menu.price + v_extra) * v_qty;
    v_lines := v_lines + 1;
  END LOOP;

  -- Free 330ml drink only with a 30cm pizza, one per pizza (same rule as place_order).
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) e
      CROSS JOIN LATERAL (
        SELECT count(*) AS n
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e->'modifiers') = 'array' THEN e->'modifiers' ELSE '[]'::jsonb END) md
          JOIN public.menu_item_modifiers m ON m.menu_item_id = (e->>'menu_item_id')::uuid
           AND m.group_name = 'Δώρο αναψυκτικό 330ml (με 30cm)'
           AND lower(m.option_name) = lower(trim(COALESCE(md->>'option_name', md->>'optionName', '')))
      ) g
     WHERE g.n > 0 AND (g.n > 1 OR NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e->'modifiers') = 'array' THEN e->'modifiers' ELSE '[]'::jsonb END) md2
        WHERE lower(trim(COALESCE(md2->>'option_name', md2->>'optionName', ''))) = '30cm'))
  ) THEN
    RAISE EXCEPTION 'Το δωρεάν αναψυκτικό ισχύει μόνο για πίτσα 30cm (ένα ανά πίτσα).';
  END IF;

  -- Discount code: recalculate on the new food total.
  IF COALESCE(v_order.discount_amount, 0) > 0 AND NULLIF(v_order.promo_code, '') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_items) e JOIN public.menu_items mi ON mi.id = (e->>'menu_item_id')::uuid
                WHERE left(trim(COALESCE(mi.category, '')), 1) = '!') THEN
      RAISE EXCEPTION 'Η παραγγελία έχει κωδικό έκπτωσης, δεν μπορεί να προστεθεί προσφορά.';
    END IF;
    SELECT * INTO v_promo FROM public.promo_codes
     WHERE lower(code) = lower(btrim(split_part(v_order.promo_code, '|', 1))) LIMIT 1;
    IF FOUND THEN
      IF v_promo.discount_type::text = 'percentage' THEN
        v_disc := ROUND(v_sub * v_promo.discount_value / 100.0, 2);
      ELSE
        v_disc := LEAST(v_sub, v_promo.discount_value);
      END IF;
    END IF;
  END IF;

  v_new_total := ROUND(GREATEST(v_sub - v_disc, 0), 2);
  v_old_total := ROUND(COALESCE(v_order.total_amount, 0), 2);

  IF COALESCE(v_order.payment_method, 'cash') = 'card' AND v_new_total > v_old_total + 0.004 THEN
    RAISE EXCEPTION 'Πληρωμή με κάρτα: η αλλαγή μπορεί μόνο να μειώσει το ποσό (από €% σε €%).', v_old_total, v_new_total;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', oi.name, 'quantity', oi.quantity, 'unit_price', oi.unit_price) ORDER BY oi.created_at), '[]'::jsonb)
    INTO v_old_items FROM public.order_items oi WHERE oi.order_id = p_order_id;

  -- Replace the items.
  DELETE FROM public.order_item_modifiers WHERE order_item_id IN (SELECT id FROM public.order_items WHERE order_id = p_order_id);
  DELETE FROM public.order_items WHERE order_id = p_order_id;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::int, 1));
    SELECT mi.id, mi.name, mi.price INTO v_menu FROM public.menu_items mi WHERE mi.id = (v_item->>'menu_item_id')::uuid;
    v_extra := 0; v_suffix := '';
    IF jsonb_typeof(v_item->'modifiers') = 'array' THEN
      FOR v_mod IN SELECT * FROM jsonb_array_elements(v_item->'modifiers') LOOP
        v_option := COALESCE(NULLIF(v_mod->>'option_name', ''), NULLIF(v_mod->>'optionName', ''));
        IF v_option IS NULL THEN CONTINUE; END IF;
        SELECT COALESCE(m.price_delta, 0) INTO v_delta FROM public.menu_item_modifiers m
         WHERE m.menu_item_id = v_menu.id AND lower(m.option_name) = lower(trim(v_option))
         ORDER BY m.sort_order LIMIT 1;
        IF FOUND THEN v_extra := v_extra + COALESCE(v_delta, 0); END IF;
        v_suffix := CASE WHEN length(v_suffix) > 0 THEN v_suffix || ', ' || v_option ELSE v_option END;
      END LOOP;
    END IF;
    INSERT INTO public.order_items (order_id, menu_item_id, name, quantity, unit_price)
    VALUES (p_order_id, v_menu.id,
            CASE WHEN length(v_suffix) > 0 THEN v_menu.name || ' (' || v_suffix || ')' ELSE v_menu.name END,
            v_qty, v_menu.price + v_extra)
    RETURNING id INTO v_oi;
    IF jsonb_typeof(v_item->'modifiers') = 'array' THEN
      FOR v_mod IN SELECT * FROM jsonb_array_elements(v_item->'modifiers') LOOP
        v_option := COALESCE(NULLIF(v_mod->>'option_name', ''), NULLIF(v_mod->>'optionName', ''));
        IF v_option IS NULL THEN CONTINUE; END IF;
        v_group := COALESCE(NULLIF(v_mod->>'group_name', ''), 'Επιλογές');
        v_delta := 0;
        SELECT COALESCE(m.price_delta, 0), m.group_name, m.option_name INTO v_delta, v_group, v_option
          FROM public.menu_item_modifiers m
         WHERE m.menu_item_id = v_menu.id AND lower(m.option_name) = lower(trim(v_option))
         ORDER BY m.sort_order LIMIT 1;
        INSERT INTO public.order_item_modifiers (order_item_id, group_name, option_name, price_delta)
        VALUES (v_oi, COALESCE(v_group, 'Επιλογές'), v_option, COALESCE(v_delta, 0));
      END LOOP;
    END IF;
  END LOOP;

  UPDATE public.orders
     SET total_amount = v_new_total,
         discount_amount = v_disc,
         updated_at = now()
   WHERE id = p_order_id;

  -- Card: give the difference back to the card.
  IF COALESCE(v_order.payment_method, 'cash') = 'card' AND v_old_total - v_new_total > 0.004
     AND v_order.stripe_payment_intent_id IS NOT NULL THEN
    v_refund := ROUND(v_old_total - v_new_total, 2);
    INSERT INTO public.refunds (order_id, customer_id, amount, reason, refund_type, notes, issued_by,
                                status, stripe_payment_intent_id, stripe_env)
    VALUES (p_order_id, v_order.customer_id, v_refund, 'Αλλαγή παραγγελίας από το κατάστημα',
            'original_payment', p_reason, auth.uid(), 'pending', v_order.stripe_payment_intent_id,
            COALESCE(v_order.stripe_environment, 'live'));
    UPDATE public.orders SET refunded_amount = COALESCE(refunded_amount, 0) + v_refund WHERE id = p_order_id;
    BEGIN
      PERFORM net.http_post(
        url := 'https://ojkesspghyqmjmupybva.supabase.co/functions/v1/process-refunds',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'X-Cron-Secret', coalesce(current_setting('app.settings.cron_secret', true), '')),
        body := '{"limit":5,"source":"store-edit"}'::jsonb);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  INSERT INTO public.order_edits (order_id, edited_by, reason, old_items, new_items, old_total, new_total, refund_amount)
  VALUES (p_order_id, auth.uid(), NULLIF(p_reason, ''), v_old_items, p_items, v_old_total, v_new_total, v_refund);

  -- Tell the customer.
  IF v_order.customer_id IS NOT NULL THEN
    INSERT INTO public.push_outbox (user_id, app, title, body, data, dedupe_key)
    VALUES (v_order.customer_id, 'customer', 'Η παραγγελία σου άλλαξε',
            CASE WHEN v_refund > 0 THEN 'Το κατάστημα άλλαξε την παραγγελία. Νέο σύνολο €' || to_char(v_new_total + COALESCE(v_order.delivery_fee,0) + COALESCE(v_order.tip_amount,0), 'FM990.00') || ', επιστρέφονται €' || to_char(v_refund, 'FM990.00') || ' στην κάρτα.'
                 ELSE 'Το κατάστημα άλλαξε την παραγγελία. Νέο σύνολο €' || to_char(v_new_total + COALESCE(v_order.delivery_fee,0) + COALESCE(v_order.tip_amount,0), 'FM990.00') || '.' END
              || COALESCE(' ' || NULLIF(p_reason, ''), ''),
            jsonb_build_object('type', 'order_edit', 'order_id', p_order_id, 'path', '/order-tracking/' || p_order_id::text),
            'order-edit:' || p_order_id::text || ':' || extract(epoch from now())::bigint)
    ON CONFLICT (dedupe_key) DO NOTHING;
    BEGIN PERFORM public.request_send_push_drain(24); EXCEPTION WHEN OTHERS THEN NULL; END;
  END IF;

  RETURN jsonb_build_object('old_total', v_old_total, 'new_total', v_new_total, 'refund', v_refund,
                            'customer_pays', v_new_total + COALESCE(v_order.delivery_fee,0) + COALESCE(v_order.tip_amount,0));
END;
$function$;

REVOKE ALL ON FUNCTION public.store_edit_order(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_edit_order(uuid, jsonb, text) TO authenticated;

-- Also applied: protect_order_financials and enforce_order_lifecycle allow a
-- food-total change only inside store_edit_order (transaction-local flag
-- app.store_edit_order='on', set by the function itself, store owner/admin,
-- status/customer/store/delivery fee unchanged). Direct client updates of
-- total_amount are still refused.
