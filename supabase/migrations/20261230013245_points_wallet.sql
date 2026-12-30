-- Points are spent like money: reserved code 'ΠΟΝΤΟΙ' at checkout, no coupon to make first.
-- Same value as before (100 points = €3, order from €10), usable from min_use_euro. Paid by Fresh2GO like other platform codes.
-- Old app versions keep using redeem_points_coupon().
ALTER TABLE public.loyalty_settings ADD COLUMN IF NOT EXISTS min_use_euro numeric NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS reward_history_order_idx ON public.reward_history (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS reward_history_user_idx ON public.reward_history (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public._apply_stacked_promos(p_codes text, p_subtotal numeric, p_store_id uuid, p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_part text;
  v_promo record;
  v_discount numeric := 0;
  v_extra numeric;
  v_remaining numeric;
  v_free boolean := false;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_first uuid := NULL;
  s public.loyalty_settings%ROWTYPE;
  v_points integer;
  v_rate numeric;
BEGIN
  PERFORM set_config('app.points_used', '0', true);
  IF (SELECT count(*) FROM unnest(string_to_array(coalesce(p_codes, ''), '|')) x WHERE length(btrim(x)) > 0) > 1 THEN
    RAISE EXCEPTION 'Μόνο ένας κωδικός ανά παραγγελία';
  END IF;

  IF btrim(coalesce(p_codes, '')) = 'ΠΟΝΤΟΙ' THEN
    SELECT * INTO s FROM public.loyalty_settings WHERE id = 1;
    IF NOT FOUND OR s.enabled IS NOT TRUE THEN RAISE EXCEPTION 'Οι πόντοι δεν είναι ενεργοί αυτή τη στιγμή'; END IF;
    IF p_subtotal < s.redeem_min_order THEN
      RAISE EXCEPTION 'Οι πόντοι ισχύουν για παραγγελία από €%', trim(to_char(s.redeem_min_order, 'FM990'));
    END IF;
    v_rate := s.redeem_block_euro / NULLIF(s.redeem_block_points, 0);
    SELECT points INTO v_points FROM public.customer_rewards WHERE user_id = p_user FOR UPDATE;
    v_discount := floor(COALESCE(v_points, 0) * COALESCE(v_rate, 0) * 100) / 100;
    IF v_discount < GREATEST(s.min_use_euro, 0.01) THEN RAISE EXCEPTION 'Δεν έχεις αρκετούς πόντους ακόμα'; END IF;
    -- At least €1 stays to pay (a card payment cannot be zero).
    v_discount := LEAST(v_discount, floor((p_subtotal - 1) * 100) / 100);
    PERFORM set_config('app.points_used', LEAST(v_points, ceil(v_discount / v_rate))::integer::text, true);
    PERFORM set_config('app.promo_discount', v_discount::text, true);
    PERFORM set_config('app.promo_free_delivery', 'false', true);
    PERFORM set_config('app.promo_id', '', true);
    PERFORM set_config('app.promo_ids', '', true);
    RETURN;
  END IF;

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
$fn$;

-- The order takes the points; a cancelled order (also an unpaid card order) or a smaller discount gives them back.
-- What was used is read from reward_history, not from the order row.
CREATE OR REPLACE FUNCTION public.order_points_ledger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_used integer; v_keep integer; v_rate numeric;
BEGIN
  IF NEW.customer_id IS NULL OR NEW.promo_code IS DISTINCT FROM 'ΠΟΝΤΟΙ' THEN RETURN NULL; END IF;
  IF TG_OP = 'INSERT' THEN
    v_used := COALESCE(nullif(current_setting('app.points_used', true), '')::integer, 0);
    PERFORM set_config('app.points_used', '0', true);
    IF v_used <= 0 THEN RAISE EXCEPTION 'Δεν έχεις αρκετούς πόντους ακόμα'; END IF;
    UPDATE customer_rewards SET points = points - v_used, updated_at = now()
     WHERE user_id = NEW.customer_id AND points >= v_used;
    IF NOT FOUND THEN RAISE EXCEPTION 'Δεν έχεις αρκετούς πόντους ακόμα'; END IF;
    INSERT INTO reward_history (user_id, order_id, points_change, reason) VALUES (NEW.customer_id, NEW.id, -v_used, 'points_used');
    RETURN NULL;
  END IF;
  SELECT COALESCE(-sum(points_change), 0) INTO v_used FROM reward_history
   WHERE order_id = NEW.id AND user_id = NEW.customer_id AND reason IN ('points_used', 'points_returned');
  IF v_used <= 0 THEN RETURN NULL; END IF;
  IF NEW.status = 'cancelled' THEN
    v_keep := 0;
  ELSE
    SELECT redeem_block_euro / NULLIF(redeem_block_points, 0) INTO v_rate FROM loyalty_settings WHERE id = 1;
    IF COALESCE(v_rate, 0) <= 0 OR NEW.discount_amount IS NOT DISTINCT FROM OLD.discount_amount THEN RETURN NULL; END IF;
    v_keep := LEAST(v_used, ceil(COALESCE(NEW.discount_amount, 0) / v_rate)::integer);
  END IF;
  IF v_keep >= v_used THEN RETURN NULL; END IF;
  UPDATE customer_rewards SET points = points + (v_used - v_keep), updated_at = now() WHERE user_id = NEW.customer_id;
  INSERT INTO reward_history (user_id, order_id, points_change, reason) VALUES (NEW.customer_id, NEW.id, v_used - v_keep, 'points_returned');
  RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.order_points_ledger() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_order_points_ledger AFTER INSERT OR UPDATE OF status, discount_amount ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.order_points_ledger();

-- A store that edits an order with points keeps the same discount (never more than the food).
DO $do$
DECLARE d text; a text := $a$    SELECT * INTO v_promo FROM public.promo_codes
     WHERE lower(code) = lower(btrim(split_part(v_order.promo_code, '|', 1))) LIMIT 1;
    IF FOUND THEN$a$;
BEGIN
  SELECT pg_get_functiondef('public.store_edit_order(uuid,jsonb,text)'::regprocedure) INTO d;
  IF (length(d) - length(replace(d, a, ''))) / length(a) <> 1 THEN RAISE EXCEPTION 'store_edit_order changed, check by hand'; END IF;
  d := replace(d, a, $b$    IF v_order.promo_code = 'ΠΟΝΤΟΙ' THEN
      v_disc := LEAST(v_order.discount_amount, GREATEST(v_sub - 1, 0));
    END IF;
$b$ || a);
  EXECUTE d;
END $do$;

-- Points earned: money the store gave back while editing is already out of the total.
CREATE OR REPLACE FUNCTION public.award_loyalty_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_settings public.loyalty_settings%ROWTYPE;
  v_points integer;
  v_refunded numeric;
BEGIN
  IF NEW.status <> 'delivered' OR (OLD.status IS NOT DISTINCT FROM 'delivered') THEN RETURN NEW; END IF;
  IF NEW.customer_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 1;
  IF NOT FOUND OR v_settings.enabled IS NOT TRUE THEN RETURN NEW; END IF;
  -- Already awarded for this order? (safety)
  IF EXISTS (SELECT 1 FROM public.reward_history WHERE order_id = NEW.id AND reason = 'order_delivered') THEN RETURN NEW; END IF;

  v_refunded := GREATEST(0, COALESCE(NEW.refunded_amount, 0)
    - COALESCE((SELECT sum(e.refund_amount) FROM public.order_edits e WHERE e.order_id = NEW.id), 0));
  v_points := FLOOR(GREATEST(0, COALESCE(NEW.total_amount, 0) - v_refunded)
                    * COALESCE(NULLIF(v_settings.points_per_euro, 0), 1))::integer;
  IF v_points <= 0 THEN RETURN NEW; END IF;

  INSERT INTO public.customer_rewards (user_id, points, lifetime_points, tier, updated_at)
  VALUES (NEW.customer_id, v_points, v_points, 'bronze', now())
  ON CONFLICT (user_id) DO UPDATE
    SET points = customer_rewards.points + v_points,
        lifetime_points = customer_rewards.lifetime_points + v_points,
        updated_at = now();
  INSERT INTO public.reward_history (user_id, order_id, points_change, reason)
  VALUES (NEW.customer_id, NEW.id, v_points, 'order_delivered');
  RETURN NEW;
END $fn$;

CREATE OR REPLACE FUNCTION public.get_loyalty_status()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_row public.customer_rewards%ROWTYPE;
  s public.loyalty_settings%ROWTYPE;
  v_coupon record;
  v_rate numeric;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO s FROM public.loyalty_settings WHERE id = 1;
  SELECT * INTO v_row FROM public.customer_rewards WHERE user_id = auth.uid();
  SELECT code, discount_value, min_order_amount, expires_at INTO v_coupon FROM public.promo_codes
   WHERE owner_user_id = auth.uid() AND is_active AND code LIKE 'PONTOI-%'
     AND (max_uses IS NULL OR current_uses < max_uses) AND (expires_at IS NULL OR expires_at > now())
   ORDER BY created_at DESC LIMIT 1;
  v_rate := COALESCE(s.redeem_block_euro, 3) / COALESCE(NULLIF(s.redeem_block_points, 0), 100);
  RETURN jsonb_build_object(
    'enabled', COALESCE(s.enabled, false),
    'points', COALESCE(v_row.points, 0),
    'lifetime_points', COALESCE(v_row.lifetime_points, 0),
    'balance_euro', floor(COALESCE(v_row.points, 0) * v_rate * 100) / 100,
    'point_euro', v_rate,
    'points_per_euro', COALESCE(NULLIF(s.points_per_euro, 0), 1),
    'min_use_euro', COALESCE(s.min_use_euro, 1),
    'tier', 'bronze',
    'current_streak', 0, 'best_streak', 0,
    'streak_last_delivered', to_jsonb(NULL::date),
    'next_milestone_day', 0, 'next_milestone_bonus', 0, 'next_milestone_label', '',
    'is_at_milestone', false,
    'redeem_points', COALESCE(s.redeem_block_points, 100),
    'redeem_euro', COALESCE(s.redeem_block_euro, 3),
    'redeem_min_order', COALESCE(s.redeem_min_order, 10),
    'coupon_code', v_coupon.code,
    'coupon_euro', v_coupon.discount_value,
    'coupon_min_order', v_coupon.min_order_amount,
    'coupon_expires_at', v_coupon.expires_at
  );
END $fn$;

CREATE OR REPLACE FUNCTION public.my_points_history()
RETURNS TABLE(created_at timestamptz, points integer, reason text, store text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT h.created_at, h.points_change::integer, split_part(h.reason, ':', 1), btrim(s.name)
    FROM reward_history h LEFT JOIN orders o ON o.id = h.order_id LEFT JOIN stores s ON s.id = o.store_id
   WHERE h.user_id = auth.uid() ORDER BY h.created_at DESC LIMIT 50
$fn$;
REVOKE ALL ON FUNCTION public.my_points_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_points_history() TO authenticated;

-- The store's minimum order is about the food, before any discount (the apps already show it like that).
CREATE OR REPLACE FUNCTION public.orders_place_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.place_order_guards(NEW.customer_id, NEW.store_id, NEW.total_amount + COALESCE(NEW.discount_amount, 0));
  RETURN NEW;
END $fn$;
