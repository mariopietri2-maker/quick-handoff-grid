-- Options (sizes, extras) were priced wrong in two ways:
--  1. The website calls attach_order_modifiers after place_order. place_order already saves the
--     options with their price, so the second call added the same price again (Goat 30cm: 13.50 instead of 10.50).
--  2. Options were matched by name only. "μοτσαρέλα" exists for the 1st and the 2nd pizza of an offer, and
--     "φράουλα" is a spread, a jam and a syrup at different prices: the first one always won, so the price
--     and the pizza written on the order could be wrong. The group the customer picked it from now comes first.
-- Older app versions send no group: for them nothing changes.
DO $patch$
DECLARE
  d text;
  n int;
  a text := 'ORDER BY m.sort_order';
  g text := $g$ORDER BY (lower(trim(m.group_name)) = lower(trim(COALESCE(v_mod->>'group_name', v_mod->>'groupName', '')))) DESC, m.sort_order$g$;
  p text := '  SELECT COALESCE(SUM(oi.unit_price * oi.quantity), 0) INTO v_prior_food';
  v text := $v$VALUES (v_oi, COALESCE(v_group, 'Επιλογές'), v_option, COALESCE(v_delta, 0));$v$;
BEGIN
  d := pg_get_functiondef('public.place_order(uuid,jsonb,text,double precision,double precision,text,numeric,numeric,text,timestamptz,numeric,text,text)'::regprocedure);
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  IF n <> 3 THEN RAISE EXCEPTION 'place_order: expected 3 places, found %', n; END IF;
  EXECUTE replace(d, a, g);

  d := pg_get_functiondef('public.store_edit_order(uuid,jsonb,text)'::regprocedure);
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  IF n <> 3 THEN RAISE EXCEPTION 'store_edit_order: expected 3 places, found %', n; END IF;
  n := (length(d) - length(replace(d, v, ''))) / length(v);
  IF n <> 1 THEN RAISE EXCEPTION 'store_edit_order: expected 1 insert, found %', n; END IF;
  -- An option that has left the menu since the order keeps its name (it used to block saving the edit).
  EXECUTE replace(replace(d, a, g), v,
    $x$VALUES (v_oi, COALESCE(v_group, NULLIF(v_mod->>'group_name', ''), 'Επιλογές'), COALESCE(v_option, NULLIF(v_mod->>'option_name', ''), NULLIF(v_mod->>'optionName', '')), COALESCE(v_delta, 0));$x$);

  d := pg_get_functiondef('public.attach_order_modifiers(uuid,jsonb)'::regprocedure);
  n := (length(d) - length(replace(d, p, ''))) / length(p);
  IF n <> 1 THEN RAISE EXCEPTION 'attach_order_modifiers: expected 1 place, found %', n; END IF;
  EXECUTE replace(d, p, $x$  -- place_order already saved the options with their price: adding them again charged them twice.
  IF EXISTS (
    SELECT 1 FROM public.order_item_modifiers om
      JOIN public.order_items oi ON oi.id = om.order_item_id
     WHERE oi.order_id = p_order_id
  ) THEN
    RETURN;
  END IF;

$x$ || p);
END
$patch$;
