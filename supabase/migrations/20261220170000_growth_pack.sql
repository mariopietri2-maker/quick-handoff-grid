-- Growth pack: invite-a-friend (€3 codes), pickup on/off per store, order-for-later checks.

-- Settings
ALTER TABLE public.loyalty_settings
  ADD COLUMN IF NOT EXISTS referral_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS referral_euro numeric NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS referral_min_order numeric NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS referral_max_rewards integer NOT NULL DEFAULT 20;

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS pickup_enabled boolean NOT NULL DEFAULT true;

-- Is the store open at a given moment (same rules as is_store_open_now, but for any time).
CREATE OR REPLACE FUNCTION public.is_store_open_at(p_store_id uuid, p_at timestamptz)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_active boolean; v_override text; v_hours jsonb; v_key text; v_day jsonb;
  v_open text; v_close text; v_open_min int; v_close_min int; v_min int;
  v_t timestamp := (p_at AT TIME ZONE 'Europe/Athens');
BEGIN
  SELECT COALESCE(is_active, true), lower(trim(COALESCE(status_override, ''))), opening_hours
    INTO v_active, v_override, v_hours FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND OR v_active IS FALSE THEN RETURN false; END IF;
  IF v_override IN ('closed', 'force_closed') THEN RETURN false; END IF;
  IF v_override = 'force_open' THEN RETURN true; END IF;
  IF v_hours IS NULL OR v_hours = '{}'::jsonb THEN RETURN true; END IF;
  v_key := (ARRAY['mon','tue','wed','thu','fri','sat','sun'])[EXTRACT(ISODOW FROM v_t)::int];
  v_day := v_hours -> v_key;
  IF v_day IS NULL THEN RETURN true; END IF;
  IF NOT COALESCE((v_day->>'enabled')::boolean, true) THEN RETURN false; END IF;
  v_open := COALESCE(v_day->>'open', ''); v_close := COALESCE(v_day->>'close', '');
  IF v_open = '' OR v_close = '' THEN RETURN true; END IF;
  BEGIN
    v_open_min := split_part(v_open, ':', 1)::int * 60 + split_part(v_open, ':', 2)::int;
    v_close_min := split_part(v_close, ':', 1)::int * 60 + split_part(v_close, ':', 2)::int;
  EXCEPTION WHEN OTHERS THEN RETURN true; END;
  v_min := EXTRACT(HOUR FROM v_t)::int * 60 + EXTRACT(MINUTE FROM v_t)::int;
  IF v_close_min <= v_open_min THEN RETURN v_min >= v_open_min OR v_min <= v_close_min; END IF;
  RETURN v_min >= v_open_min AND v_min <= v_close_min;
END $$;

-- place_order: scheduled time at least ~30 min ahead and inside opening hours; pickup only if the store allows it.
DO $do$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.place_order'::regproc);
  d := replace(d,
$a$    IF p_scheduled_for <= now() THEN
      RAISE EXCEPTION 'Η ώρα προγραμματισμένης παράδοσης πρέπει να είναι στο μέλλον.';
    END IF;$a$,
$b$    IF p_scheduled_for < now() + interval '20 minutes' THEN
      RAISE EXCEPTION 'Διάλεξε ώρα τουλάχιστον 30 λεπτά από τώρα.';
    END IF;
    IF NOT public.is_store_open_at(p_store_id, p_scheduled_for) THEN
      RAISE EXCEPTION 'Το κατάστημα δεν είναι ανοιχτό εκείνη την ώρα. Διάλεξε άλλη ώρα.';
    END IF;$b$);
  d := replace(d,
$a$  IF v_fulfilment = 'pickup' THEN
    v_delivery_address := COALESCE(v_delivery_address, v_store_name);$a$,
$b$  IF v_fulfilment = 'pickup' THEN
    IF NOT COALESCE((SELECT pickup_enabled FROM public.stores WHERE id = p_store_id), true) THEN
      RAISE EXCEPTION 'Αυτό το κατάστημα δεν δέχεται παραλαβή από το κατάστημα.';
    END IF;
    v_delivery_address := COALESCE(v_delivery_address, v_store_name);$b$);
  IF position('is_store_open_at' in d) = 0 OR position('pickup_enabled' in d) = 0 THEN
    RAISE EXCEPTION 'place_order patch failed';
  END IF;
  EXECUTE d;
END $do$;

-- ---------- Invite a friend ----------
CREATE UNIQUE INDEX IF NOT EXISTS referral_tracking_one_per_referee ON public.referral_tracking (referee_id);
CREATE OR REPLACE FUNCTION public._new_friend_code(p_prefix text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
BEGIN
  LOOP
    c := p_prefix;
    FOR i IN 1..6 LOOP c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1); END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM promo_codes WHERE upper(code) = c)
          AND NOT EXISTS (SELECT 1 FROM referral_codes WHERE upper(code) = c);
  END LOOP;
  RETURN c;
END $$;

-- My invite code + stats (creates the code the first time).
CREATE OR REPLACE FUNCTION public.get_my_invite()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_uid uuid := auth.uid(); s loyalty_settings%ROWTYPE; v_code text;
  v_invited int; v_done int; v_can_apply boolean; v_friend_code text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO s FROM loyalty_settings WHERE id = 1;
  SELECT code INTO v_code FROM referral_codes
   WHERE referrer_id = v_uid AND referral_type = 'customer' AND is_active ORDER BY created_at LIMIT 1;
  IF v_code IS NULL THEN
    v_code := public._new_friend_code('F2G');
    INSERT INTO referral_codes (referrer_id, code, referral_type, customer_reward, referrer_reward, expires_at, is_active)
    VALUES (v_uid, v_code, 'customer', s.referral_euro, s.referral_euro, NULL, true);
  END IF;
  SELECT count(*), count(*) FILTER (WHERE referral_status = 'completed' AND referrer_credited) INTO v_invited, v_done
    FROM referral_tracking WHERE referrer_id = v_uid;
  v_can_apply := NOT EXISTS (SELECT 1 FROM referral_tracking WHERE referee_id = v_uid)
    AND NOT EXISTS (SELECT 1 FROM orders WHERE customer_id = v_uid AND status <> 'cancelled')
    AND (SELECT created_at FROM auth.users WHERE id = v_uid) > now() - interval '30 days';
  SELECT code INTO v_friend_code FROM promo_codes
   WHERE owner_user_id = v_uid AND code LIKE 'FILOS-%' AND is_active
     AND (max_uses IS NULL OR current_uses < max_uses) AND (expires_at IS NULL OR expires_at > now())
   ORDER BY created_at LIMIT 1;
  RETURN jsonb_build_object(
    'enabled', COALESCE(s.referral_enabled, false), 'code', v_code,
    'reward_euro', s.referral_euro, 'min_order', s.referral_min_order,
    'invited', v_invited, 'completed', v_done, 'earned_euro', v_done * s.referral_euro,
    'can_apply', v_can_apply, 'unused_code', v_friend_code);
END $$;

-- New customer enters a friend's code → gets a €3 code for the first order.
CREATE OR REPLACE FUNCTION public.apply_invite_code(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_uid uuid := auth.uid(); s loyalty_settings%ROWTYPE; r referral_codes%ROWTYPE; v_new text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO s FROM loyalty_settings WHERE id = 1;
  IF NOT COALESCE(s.referral_enabled, false) THEN RAISE EXCEPTION 'Οι προσκλήσεις δεν είναι ενεργές αυτή τη στιγμή'; END IF;
  SELECT * INTO r FROM referral_codes
   WHERE upper(code) = upper(trim(p_code)) AND referral_type = 'customer' AND is_active
     AND (expires_at IS NULL OR expires_at > now());
  IF NOT FOUND THEN RAISE EXCEPTION 'Ο κωδικός πρόσκλησης δεν υπάρχει'; END IF;
  IF r.referrer_id = v_uid THEN RAISE EXCEPTION 'Δεν μπορείς να βάλεις τον δικό σου κωδικό'; END IF;
  IF EXISTS (SELECT 1 FROM referral_tracking WHERE referee_id = v_uid) THEN
    RAISE EXCEPTION 'Έχεις ήδη χρησιμοποιήσει κωδικό πρόσκλησης';
  END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE customer_id = v_uid AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'Ο κωδικός πρόσκλησης ισχύει μόνο για νέους πελάτες';
  END IF;
  IF (SELECT created_at FROM auth.users WHERE id = v_uid) < now() - interval '30 days' THEN
    RAISE EXCEPTION 'Ο κωδικός πρόσκλησης ισχύει μόνο για νέους λογαριασμούς';
  END IF;

  INSERT INTO referral_tracking (referral_code_id, referrer_id, referee_id, referral_status)
  VALUES (r.id, r.referrer_id, v_uid, 'pending');
  UPDATE referral_codes SET current_uses = COALESCE(current_uses, 0) + 1, updated_at = now() WHERE id = r.id;

  v_new := public._new_friend_code('FILOS-');
  INSERT INTO promo_codes (code, discount_type, discount_value, min_order_amount, max_uses, current_uses,
                           is_active, owner_user_id, expires_at, once_per_customer)
  VALUES (v_new, 'fixed', s.referral_euro, s.referral_min_order, 1, 0, true, v_uid, now() + interval '60 days', false);

  RETURN jsonb_build_object('code', v_new, 'euro', s.referral_euro, 'min_order', s.referral_min_order,
                            'expires_at', now() + interval '60 days');
END $$;

-- Friend's first delivered order → the inviter gets a €3 code (max referral_max_rewards).
CREATE OR REPLACE FUNCTION public.complete_referral_reward()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  t referral_tracking%ROWTYPE; s loyalty_settings%ROWTYPE; v_done int; v_new text;
  v_ref_phone text; v_new_phone text;
BEGIN
  IF NEW.status <> 'delivered' OR OLD.status = 'delivered' OR NEW.customer_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO t FROM referral_tracking WHERE referee_id = NEW.customer_id AND referral_status = 'pending' LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  SELECT * INTO s FROM loyalty_settings WHERE id = 1;

  SELECT count(*) INTO v_done FROM referral_tracking WHERE referrer_id = t.referrer_id AND referral_status = 'completed' AND referrer_credited;
  SELECT nullif(regexp_replace(coalesce(phone,''), '\D', '', 'g'), '') INTO v_ref_phone FROM profiles WHERE user_id = t.referrer_id;
  SELECT nullif(regexp_replace(coalesce(phone,''), '\D', '', 'g'), '') INTO v_new_phone FROM profiles WHERE user_id = NEW.customer_id;

  IF v_done >= COALESCE(s.referral_max_rewards, 20) OR (v_ref_phone IS NOT NULL AND v_ref_phone = v_new_phone) THEN
    UPDATE referral_tracking SET referral_status = 'completed', referrer_credited = false, referee_credited = true,
           first_order_id = NEW.id, credited_at = now() WHERE id = t.id;
    RETURN NEW;
  END IF;

  v_new := public._new_friend_code('FILOS-');
  INSERT INTO promo_codes (code, discount_type, discount_value, min_order_amount, max_uses, current_uses,
                           is_active, owner_user_id, expires_at, once_per_customer)
  VALUES (v_new, 'fixed', s.referral_euro, s.referral_min_order, 1, 0, true, t.referrer_id, now() + interval '90 days', false);

  UPDATE referral_tracking SET referral_status = 'completed', referrer_credited = true, referee_credited = true,
         first_order_id = NEW.id, credited_at = now() WHERE id = t.id;

  INSERT INTO push_outbox (user_id, app, title, body, data, dedupe_key)
  VALUES (t.referrer_id, 'customer', 'Κέρδισες €' || to_char(s.referral_euro, 'FM990.##') || '!',
          'Ο φίλος σου έκανε την πρώτη του παραγγελία. Ο κωδικός ' || v_new || ' σε περιμένει στον λογαριασμό σου.',
          jsonb_build_object('type', 'referral_reward', 'code', v_new), 'referral:' || t.id::text);
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public._new_friend_code(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_invite() TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_invite_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_store_open_at(uuid, timestamptz) TO anon, authenticated;

-- The old wallet-based referral entry point is retired.
CREATE OR REPLACE FUNCTION public.apply_referral_code(p_referral_code character varying)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN RETURN public.apply_invite_code(p_referral_code); END $$;
