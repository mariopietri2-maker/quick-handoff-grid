-- Auto-close stores when weekly opening_hours end (Europe/Athens).
-- status_override: closed/force_closed = always closed; force_open = always open;
-- open/null = follow schedule.

CREATE OR REPLACE FUNCTION public.is_store_open_now(p_store_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_active boolean;
  v_override text;
  v_hours jsonb;
  v_key text;
  v_day jsonb;
  v_enabled boolean;
  v_open text;
  v_close text;
  v_open_min int;
  v_close_min int;
  v_now_min int;
  v_now timestamp := (now() AT TIME ZONE 'Europe/Athens');
BEGIN
  SELECT COALESCE(is_active, true), lower(trim(COALESCE(status_override, ''))), opening_hours
    INTO v_active, v_override, v_hours
  FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_active IS FALSE THEN RETURN false; END IF;
  IF v_override IN ('closed', 'force_closed') THEN RETURN false; END IF;
  IF v_override = 'force_open' THEN RETURN true; END IF;

  IF v_hours IS NULL OR v_hours = '{}'::jsonb THEN RETURN true; END IF;

  v_key := CASE EXTRACT(ISODOW FROM v_now)::int
    WHEN 1 THEN 'mon' WHEN 2 THEN 'tue' WHEN 3 THEN 'wed'
    WHEN 4 THEN 'thu' WHEN 5 THEN 'fri' WHEN 6 THEN 'sat'
    ELSE 'sun' END;

  v_day := v_hours -> v_key;
  IF v_day IS NULL THEN RETURN true; END IF;

  v_enabled := COALESCE((v_day->>'enabled')::boolean, true);
  IF NOT v_enabled THEN RETURN false; END IF;

  v_open := COALESCE(v_day->>'open', '');
  v_close := COALESCE(v_day->>'close', '');
  IF v_open = '' OR v_close = '' THEN RETURN true; END IF;

  BEGIN
    v_open_min := (split_part(v_open, ':', 1)::int * 60) + split_part(v_open, ':', 2)::int;
    v_close_min := (split_part(v_close, ':', 1)::int * 60) + split_part(v_close, ':', 2)::int;
  EXCEPTION WHEN OTHERS THEN
    RETURN true;
  END;

  v_now_min := (EXTRACT(HOUR FROM v_now)::int * 60) + EXTRACT(MINUTE FROM v_now)::int;

  IF v_close_min <= v_open_min THEN
    RETURN v_now_min >= v_open_min OR v_now_min <= v_close_min;
  END IF;
  RETURN v_now_min >= v_open_min AND v_now_min <= v_close_min;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.is_store_open_now(uuid) TO authenticated, anon, service_role;

-- place_order already patched live to call is_store_open_now(p_store_id).
