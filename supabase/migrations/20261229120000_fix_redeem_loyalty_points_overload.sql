-- Fix: redeem_loyalty_points had two overloads (int4 + numeric).
-- Postgres cannot pick one when called with a number → redeem fails.
-- Keep a single integer version matching the app tiers (10 / 30 / 50).

DROP FUNCTION IF EXISTS public.redeem_loyalty_points(integer);
DROP FUNCTION IF EXISTS public.redeem_loyalty_points(int4);
DROP FUNCTION IF EXISTS public.redeem_loyalty_points(numeric);
DROP FUNCTION IF EXISTS public.redeem_loyalty_points(p_points integer);
DROP FUNCTION IF EXISTS public.redeem_loyalty_points(p_points int4);
DROP FUNCTION IF EXISTS public.redeem_loyalty_points(p_points numeric);

-- Ensure settings row exists with platform defaults: 1€ = 1 point
INSERT INTO public.loyalty_settings (id, enabled, points_per_euro, redeem_points_per_euro, tier_silver, tier_gold, tier_platinum)
VALUES (1, true, 1, 10, 100, 500, 1500)
ON CONFLICT (id) DO UPDATE SET
  enabled = COALESCE(public.loyalty_settings.enabled, true),
  points_per_euro = COALESCE(NULLIF(public.loyalty_settings.points_per_euro, 0), 1),
  redeem_points_per_euro = COALESCE(NULLIF(public.loyalty_settings.redeem_points_per_euro, 0), 10),
  updated_at = now();

CREATE OR REPLACE FUNCTION public.redeem_loyalty_points(p_points integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bal numeric;
  v_rate numeric;
  v_euro numeric;
  v_code text;
  v_coupon_id uuid;
  v_new_bal numeric;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_points IS NULL OR p_points <= 0 THEN
    RAISE EXCEPTION 'Invalid points amount';
  END IF;

  -- Allowed fixed tiers only (matches customer app coupons)
  IF p_points NOT IN (10, 30, 50) THEN
    RAISE EXCEPTION 'Allowed redeem amounts: 10, 30 or 50 points';
  END IF;

  SELECT COALESCE(points_balance, 0) INTO v_bal
  FROM public.loyalty_points
  WHERE user_id = v_uid
  FOR UPDATE;

  IF v_bal IS NULL THEN
    RAISE EXCEPTION 'No loyalty account';
  END IF;

  IF v_bal < p_points THEN
    RAISE EXCEPTION 'Insufficient points';
  END IF;

  SELECT COALESCE(NULLIF(redeem_points_per_euro, 0), 10) INTO v_rate
  FROM public.loyalty_settings
  WHERE id = 1;

  IF v_rate IS NULL OR v_rate <= 0 THEN
    v_rate := 10;
  END IF;

  v_euro := ROUND((p_points::numeric / v_rate), 2);
  -- Fixed mapping aligned with product: 10→€1, 30→€3, 50→€5
  IF p_points = 10 THEN v_euro := 1;
  ELSIF p_points = 30 THEN v_euro := 3;
  ELSIF p_points = 50 THEN v_euro := 5;
  END IF;

  v_new_bal := v_bal - p_points;

  UPDATE public.loyalty_points
  SET points_balance = v_new_bal,
      updated_at = now()
  WHERE user_id = v_uid;

  INSERT INTO public.loyalty_ledger (user_id, points_amount, transaction_type, description, balance_after)
  VALUES (v_uid, -p_points, 'redeem', format('Redeem %s points → €%s coupon', p_points, v_euro), v_new_bal);

  -- Generate a unique one-time coupon code
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  INSERT INTO public.promo_codes (
    code,
    discount_type,
    discount_value,
    min_order_amount,
    max_uses,
    current_uses,
    is_active,
    free_delivery,
    owner_user_id,
    expires_at
  )
  VALUES (
    v_code,
    'fixed'::public.discount_type,
    v_euro,
    0,
    1,
    0,
    true,
    false,
    v_uid,
    now() + interval '30 days'
  )
  RETURNING id INTO v_coupon_id;

  RETURN jsonb_build_object(
    'ok', true,
    'points_spent', p_points,
    'discount_euro', v_euro,
    'code', v_code,
    'coupon_id', v_coupon_id,
    'balance', v_new_bal
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_loyalty_points(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_points(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_points(integer) TO service_role;

-- Prefer coupon-tier RPC used by native app (10/30/50 via p_tier)
CREATE OR REPLACE FUNCTION public.redeem_loyalty_coupon(p_tier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_points integer;
BEGIN
  v_points := CASE lower(coalesce(p_tier, ''))
    WHEN '1' THEN 10
    WHEN '3' THEN 30
    WHEN '5' THEN 50
    WHEN 'euro1' THEN 10
    WHEN 'euro3' THEN 30
    WHEN 'euro5' THEN 50
    WHEN '10' THEN 10
    WHEN '30' THEN 30
    WHEN '50' THEN 50
    ELSE NULL
  END;

  IF v_points IS NULL THEN
    RAISE EXCEPTION 'Invalid tier. Use 1/3/5 (€) or 10/30/50 points';
  END IF;

  RETURN public.redeem_loyalty_points(v_points);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_loyalty_coupon(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_coupon(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_coupon(text) TO service_role;
