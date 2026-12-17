-- CI ship gate: AAB workflow calls this before building.
-- Fails the build if place_order is broken or no stores are open.
CREATE OR REPLACE FUNCTION public.order_ship_gate()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_guards text;
  v_open int;
  v_place boolean;
  v_ok boolean;
  v_reasons text[] := ARRAY[]::text[];
BEGIN
  SELECT prosrc INTO v_guards FROM pg_proc WHERE proname = 'place_order_guards' LIMIT 1;
  SELECT EXISTS(SELECT 1 FROM pg_proc WHERE proname = 'place_order') INTO v_place;
  SELECT count(*) INTO v_open
  FROM stores
  WHERE COALESCE(is_active, true)
    AND status_override IS DISTINCT FROM 'closed'
    AND public.is_store_open_now(id);

  IF v_guards IS NULL THEN
    v_reasons := array_append(v_reasons, 'place_order_guards missing');
  ELSIF position('rejected' in v_guards) > 0 THEN
    v_reasons := array_append(v_reasons, 'guards still reference rejected status');
  END IF;
  IF NOT v_place THEN
    v_reasons := array_append(v_reasons, 'place_order missing');
  END IF;
  IF v_open < 1 THEN
    v_reasons := array_append(v_reasons, 'no open stores');
  END IF;

  v_ok := cardinality(v_reasons) = 0;
  RETURN jsonb_build_object(
    'ok', v_ok,
    'stores_open', v_open,
    'reasons', to_jsonb(v_reasons)
  );
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.order_ship_gate() TO anon, authenticated;
