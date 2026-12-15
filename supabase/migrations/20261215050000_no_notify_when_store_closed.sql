-- Closed stores must not accept orders or receive new-order notifications.
-- Align is_store_open_now with store app: status_override must be 'open'
-- (or force_open), then weekly schedule + pause + is_active apply.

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
  v_pause timestamptz;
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
  SELECT COALESCE(is_active, true),
         lower(trim(COALESCE(status_override, ''))),
         opening_hours,
         pause_until
    INTO v_active, v_override, v_hours, v_pause
  FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_active IS FALSE THEN RETURN false; END IF;
  IF v_override IN ('closed', 'force_closed') THEN RETURN false; END IF;
  -- Manual open required (matches StoreOpennessToggle / customer app).
  IF v_override NOT IN ('open', 'force_open') THEN RETURN false; END IF;
  IF v_pause IS NOT NULL AND v_pause > now() THEN RETURN false; END IF;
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

-- Reject order inserts when store is closed.
CREATE OR REPLACE FUNCTION public.orders_place_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('placed', 'pending') THEN
    IF NOT public.is_store_open_now(NEW.store_id) THEN
      RAISE EXCEPTION 'Το κατάστημα είναι κλειστό αυτή τη στιγμή';
    END IF;
  END IF;
  PERFORM public.place_order_guards(NEW.customer_id, NEW.store_id, NEW.total_amount);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_place_guard ON public.orders;
CREATE TRIGGER trg_orders_place_guard
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_place_guard();

-- No push for closed stores.
CREATE OR REPLACE FUNCTION public.notify_store_on_placed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_name text;
BEGIN
  IF NEW.status IS DISTINCT FROM 'placed'::order_status THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'placed'::order_status THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_store_open_now(NEW.store_id) THEN
    RETURN NEW;
  END IF;

  SELECT owner_id, name INTO v_owner, v_name
  FROM public.stores WHERE id = NEW.store_id;

  IF v_owner IS NOT NULL THEN
    INSERT INTO public.push_outbox (user_id, app, title, body, data, dedupe_key)
    VALUES (
      v_owner,
      'store',
      'Νέα παραγγελία',
      COALESCE(v_name, 'Κατάστημα') || ' · ' || COALESCE(NEW.payment_method, 'order') || ' · #' || left(NEW.id::text, 8),
      jsonb_build_object('type', 'new_order', 'order_id', NEW.id, 'payment_method', NEW.payment_method),
      'store-placed:' || NEW.id::text
    )
    ON CONFLICT (dedupe_key) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
