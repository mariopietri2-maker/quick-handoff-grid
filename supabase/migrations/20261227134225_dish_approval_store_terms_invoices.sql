-- 1. New dishes from stores wait for the admin before customers see them.
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved', 'pending', 'rejected')),
  ADD COLUMN IF NOT EXISTS approval_note text;

CREATE OR REPLACE FUNCTION public.guard_menu_item_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF auth.uid() IS NULL OR has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.approval_status := 'pending';
    NEW.approval_note := NULL;
    NEW.is_available := false;
    IF NEW.image_url IS NOT NULL AND NEW.image_url NOT LIKE 'https://ojkesspghyqmjmupybva.supabase.co/storage/v1/object/public/item-images/' || NEW.store_id || '/%' THEN
      RAISE EXCEPTION 'Ανέβασε τη φωτογραφία από την εφαρμογή';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.store_id IS DISTINCT FROM OLD.store_id THEN RAISE EXCEPTION 'Not allowed'; END IF;
  NEW.approval_status := OLD.approval_status;
  NEW.approval_note := OLD.approval_note;
  IF OLD.approval_status <> 'approved' THEN
    NEW.is_available := false;
    -- Correcting a rejected dish sends it to the admin again.
    IF OLD.approval_status = 'rejected'
       AND (NEW.name, NEW.price, NEW.category, NEW.description, NEW.image_url)
           IS DISTINCT FROM (OLD.name, OLD.price, OLD.category, OLD.description, OLD.image_url) THEN
      NEW.approval_status := 'pending';
      NEW.approval_note := NULL;
    END IF;
  END IF;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.guard_menu_item_approval() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_menu_items_approval BEFORE INSERT OR UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_menu_item_approval();

-- Photos: admins any dish; a store only its own dishes that are not live yet, from its own folder.
CREATE OR REPLACE FUNCTION public.guard_menu_item_image_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.image_url IS DISTINCT FROM OLD.image_url
     AND NOT public.has_role(auth.uid(), 'admin')
     AND NOT (OLD.approval_status <> 'approved'
       AND EXISTS (SELECT 1 FROM stores s WHERE s.id = OLD.store_id AND s.owner_id = auth.uid())
       AND (NEW.image_url IS NULL
            OR NEW.image_url LIKE 'https://ojkesspghyqmjmupybva.supabase.co/storage/v1/object/public/item-images/' || OLD.store_id || '/%')) THEN
    RAISE EXCEPTION 'Only admins can change menu item images';
  END IF;
  RETURN NEW;
END $fn$;
-- The upload rule compared the store's NAME with the folder, so it was never true. New files only: a live photo cannot be replaced.
ALTER POLICY "Store owners upload item-images" ON storage.objects
  WITH CHECK (bucket_id = 'item-images' AND EXISTS (
    SELECT 1 FROM public.stores s WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid()));

ALTER POLICY "Menu items viewable by everyone" ON public.menu_items
  USING (approval_status = 'approved'
    OR has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.stores s WHERE s.id = menu_items.store_id AND s.owner_id = auth.uid()));

-- Admin panel only (bell), at most one per store per hour.
CREATE OR REPLACE FUNCTION public.alert_dish_pending()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_store text;
BEGIN
  IF NEW.approval_status = 'pending' AND (TG_OP = 'INSERT' OR OLD.approval_status <> 'pending') THEN
    SELECT btrim(name) INTO v_store FROM stores WHERE id = NEW.store_id;
    PERFORM enqueue_alert(p_event_type => 'dish_pending', p_severity => 'warn',
      p_title => 'Νέο πιάτο για έγκριση',
      p_body => v_store || ': ' || NEW.name || '. Δες το στα «Νέα πιάτα».',
      p_data => jsonb_build_object('store_id', NEW.store_id, 'menu_item_id', NEW.id),
      p_dedupe_key => 'dish-pending:' || NEW.store_id || ':' || to_char(now(), 'YYYYMMDDHH24'));
  END IF;
  RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.alert_dish_pending() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_menu_items_pending_alert AFTER INSERT OR UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.alert_dish_pending();

-- p_seen: the version the admin looked at. If the store changed the dish meanwhile, look again.
CREATE OR REPLACE FUNCTION public.admin_review_dish(p_item_id uuid, p_approve boolean, p_note text DEFAULT NULL, p_seen timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v menu_items%ROWTYPE;
BEGIN
  IF NOT has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO v FROM menu_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Το πιάτο δεν υπάρχει'; END IF;
  IF p_seen IS NOT NULL AND v.updated_at IS DISTINCT FROM p_seen THEN RAISE EXCEPTION 'Το κατάστημα άλλαξε το πιάτο. Δες το ξανά.'; END IF;
  UPDATE menu_items SET
    approval_status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    approval_note = CASE WHEN p_approve THEN NULL ELSE nullif(btrim(coalesce(p_note, '')), '') END,
    is_available = p_approve, is_snoozed = false
  WHERE id = p_item_id;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_review_dish(uuid, boolean, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_dish(uuid, boolean, text, timestamptz) TO authenticated;

-- 2. Commission and card fee terms: read by the store itself and admins, changed by admins only.
CREATE OR REPLACE FUNCTION public.store_terms()
RETURNS TABLE(store_id uuid, commission_pct numeric, ext_commission_pct numeric, ext_flat_fee numeric, ext_margin_pct numeric, card_fee_mode text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT s.id, s.commission_pct, s.ext_commission_pct, s.ext_flat_fee, s.ext_margin_pct, s.card_fee_mode
    FROM stores s WHERE s.owner_id = auth.uid() OR has_role(auth.uid(), 'admin')
$fn$;
REVOKE ALL ON FUNCTION public.store_terms() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_terms() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_store_commission(p_store_id uuid, p_food_total numeric)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NOT (has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM stores s WHERE s.id = p_store_id AND s.owner_id = auth.uid())) THEN
    RETURN NULL;
  END IF;
  RETURN resolve_commission_pct(p_store_id, p_food_total);
END $fn$;
REVOKE ALL ON FUNCTION public.my_store_commission(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_store_commission(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_store_terms()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF auth.uid() IS NULL OR has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.commission_pct := NULL; NEW.ext_commission_pct := 15; NEW.ext_flat_fee := 4; NEW.ext_margin_pct := 20; NEW.card_fee_mode := 'flat';
    RETURN NEW;
  END IF;
  IF (NEW.commission_pct, NEW.ext_commission_pct, NEW.ext_flat_fee, NEW.ext_margin_pct, NEW.ext_billing_mode, NEW.card_fee_mode,
      NEW.suspended_at, NEW.suspension_reason, NEW.store_role, NEW.fulfilment_mode)
     IS DISTINCT FROM
     (OLD.commission_pct, OLD.ext_commission_pct, OLD.ext_flat_fee, OLD.ext_margin_pct, OLD.ext_billing_mode, OLD.card_fee_mode,
      OLD.suspended_at, OLD.suspension_reason, OLD.store_role, OLD.fulfilment_mode) THEN
    RAISE EXCEPTION 'Μόνο το Fresh2GO αλλάζει τους όρους συνεργασίας';
  END IF;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.guard_store_terms() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_guard_store_terms BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.guard_store_terms();

-- 3. Tax number and legal name in the store's public info.
ALTER TABLE public.stores ADD CONSTRAINT stores_afm_digits CHECK (afm IS NULL OR afm ~ '^[0-9]{9}$');
CREATE OR REPLACE VIEW public.stores_public AS
 SELECT id, owner_id, name, address, latitude, longitude, image_url, cover_image_url, tagline, promo_badge, highlight_color,
    is_active, busy_mode, prep_buffer_minutes, opening_hours, holiday_dates, promotion_status, promotion_starts_at,
    promotion_ends_at, covers_delivery_fee, delivery_fee, delivery_free_min, min_order_amount, fulfilment_mode, created_at,
    updated_at, status_override, pause_until, menu_category_order, pickup_enabled, auto_close_at, delivery_radius_km, delivery_area,
    afm, legal_name
   FROM stores
  WHERE is_active = true AND suspended_at IS NULL;

-- 4. Commission invoices typed by hand into AADE's e-timologio (one per store and month). Epsilon stays separate.
CREATE TABLE IF NOT EXISTS public.platform_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id),
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  net numeric(10,2) NOT NULL,
  vat numeric(10,2) NOT NULL,
  total numeric(10,2) NOT NULL,
  number text,
  mark text NOT NULL CHECK (mark ~ '^[0-9]{10,20}$'),
  issued_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Athens')::date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, month)
);
ALTER TABLE public.platform_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage platform invoices" ON public.platform_invoices FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Stores read their platform invoices" ON public.platform_invoices FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = platform_invoices.store_id AND s.owner_id = auth.uid()));
REVOKE ALL ON public.platform_invoices FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_invoices TO authenticated;

-- What Fresh2GO kept from each store in a month: commission, card fees, ads.
CREATE OR REPLACE FUNCTION public.admin_month_charges(p_month date)
RETURNS TABLE(store_id uuid, name text, legal_name text, afm text, doy text, address text, orders integer, commission numeric, card_fees numeric, ads numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_from timestamptz := date_trunc('month', p_month)::timestamp AT TIME ZONE 'Europe/Athens';
  v_to timestamptz := (date_trunc('month', p_month) + interval '1 month')::timestamp AT TIME ZONE 'Europe/Athens';
BEGIN
  IF NOT has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT s.id, btrim(s.name), s.legal_name, s.afm, s.doy, s.address,
    coalesce(o.n, 0)::int, coalesce(o.c, 0), coalesce(l.card, 0), coalesce(l.ads, 0)
  FROM stores s
  LEFT JOIN (SELECT x.store_id AS sid, count(*) n, round(sum(coalesce(x.platform_profit, 0)), 2) c FROM orders x
              WHERE x.status = 'delivered' AND x.commission_settled_at >= v_from AND x.commission_settled_at < v_to GROUP BY 1) o ON o.sid = s.id
  LEFT JOIN (SELECT y.store_id AS sid,
                    round(-sum(y.amount) FILTER (WHERE y.type = 'card_fee'), 2) card,
                    round(-sum(y.amount) FILTER (WHERE y.type ~ '^ad_'), 2) ads
               FROM store_wallet_ledger y WHERE y.created_at >= v_from AND y.created_at < v_to GROUP BY 1) l ON l.sid = s.id
  WHERE s.is_active OR o.n > 0 OR l.sid IS NOT NULL
  ORDER BY 2;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_month_charges(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_month_charges(date) TO authenticated;
