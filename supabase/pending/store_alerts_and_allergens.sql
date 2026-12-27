-- 1. Store notifications. They never worked with the page closed: the key pair they need was never on
--    the server. The push function makes its own pair once. The private half stays in the Vault, readable
--    by the server role only; the store app reads the public half.
CREATE OR REPLACE FUNCTION public.init_push_keys(p_public text, p_private text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE v text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('store_push_keys'));
  SELECT s.decrypted_secret INTO v FROM vault.decrypted_secrets s WHERE s.name = 'store_push_keys' LIMIT 1;
  IF v IS NULL THEN
    IF p_public !~ '^[A-Za-z0-9_-]{80,95}$' OR p_private !~ '^[A-Za-z0-9_-]{40,50}$' THEN
      RAISE EXCEPTION 'bad key pair';
    END IF;
    v := jsonb_build_object('public', p_public, 'private', p_private)::text;
    PERFORM vault.create_secret(v, 'store_push_keys', 'Key pair for store notifications, made by the send-push function.');
  END IF;
  RETURN v::jsonb;
END
$fn$;

CREATE OR REPLACE FUNCTION public.get_push_keys()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT s.decrypted_secret::jsonb FROM vault.decrypted_secrets s WHERE s.name = 'store_push_keys' LIMIT 1
$fn$;

CREATE OR REPLACE FUNCTION public.get_push_public_key()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT s.decrypted_secret::jsonb ->> 'public' FROM vault.decrypted_secrets s WHERE s.name = 'store_push_keys' LIMIT 1
$fn$;

REVOKE ALL ON FUNCTION public.init_push_keys(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_push_keys() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_push_public_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.init_push_keys(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_push_keys() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_push_public_key() TO authenticated, service_role;

-- "Δοκιμή ειδοποίησης" in the store app: one push to the owner's own devices, at most one a minute.
CREATE OR REPLACE FUNCTION public.send_test_store_push()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_name text;
BEGIN
  SELECT btrim(s.name) INTO v_name FROM stores s WHERE s.owner_id = v_user ORDER BY s.is_active DESC LIMIT 1;
  IF v_user IS NULL OR v_name IS NULL THEN
    RAISE EXCEPTION 'Μόνο για καταστήματα';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = v_user AND t.app = 'store') THEN
    RETURN 'no_device';
  END IF;
  INSERT INTO push_outbox (user_id, app, title, body, data, dedupe_key)
  VALUES (v_user, 'store', 'Οι ειδοποιήσεις δουλεύουν',
          'Έτσι θα έρχονται οι παραγγελίες του ' || v_name || ' όταν η σελίδα είναι κλειστή.',
          jsonb_build_object('type', 'test'),
          'store-test:' || v_user || ':' || to_char(now(), 'YYYYMMDDHH24MI'))
  ON CONFLICT (dedupe_key) DO NOTHING;
  PERFORM request_send_push_drain(10);
  RETURN 'sent';
END
$fn$;
REVOKE ALL ON FUNCTION public.send_test_store_push() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_test_store_push() TO authenticated, service_role;

-- 2. Opening reminder: store messages that could not be delivered within 20 minutes are given up. Later they
--    mean nothing, and they would hold back the store's next order alert (one goes out per store at a time).
CREATE OR REPLACE FUNCTION public.remind_stores_to_open(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_local timestamp := p_now AT TIME ZONE 'Europe/Athens';
  v_date text := to_char(p_now AT TIME ZONE 'Europe/Athens', 'YYYY-MM-DD');
  v_day text := (ARRAY['sun','mon','tue','wed','thu','fri','sat'])[extract(dow FROM p_now AT TIME ZONE 'Europe/Athens')::int + 1];
  v_open_at timestamptz;
  v_open text;
  v_late int;   -- minutes after the posted opening time
  v_step int;
  v_count int := 0;
  r record;
BEGIN
  UPDATE push_outbox o
     SET sent_at = p_now, error = 'skipped_expired'
   WHERE o.app = 'store' AND o.sent_at IS NULL
     AND (o.created_at < p_now - interval '20 minutes'
          OR (o.data ->> 'type' = 'open_reminder'
              AND EXISTS (SELECT 1 FROM stores s WHERE s.id::text = o.data ->> 'store_id' AND s.status_override IN ('open', 'force_open'))));

  FOR r IN
    SELECT s.id, btrim(s.name) AS name, s.owner_id, s.opening_hours -> v_day AS today
      FROM stores s
     WHERE s.is_active AND s.owner_id IS NOT NULL
       AND coalesce(s.status_override, '') NOT IN ('open', 'force_open')
       AND NOT (v_local::date = ANY (coalesce(s.holiday_dates, '{}'::date[])))
  LOOP
    v_open := coalesce(r.today ->> 'open', '');
    CONTINUE WHEN coalesce(r.today ->> 'enabled', 'true') = 'false' OR v_open !~ '^[0-9]{1,2}:[0-9]{2}$';
    v_open_at := ((v_date || ' ' || v_open)::timestamp) AT TIME ZONE 'Europe/Athens';
    v_late := floor(extract(epoch FROM (p_now - v_open_at)) / 60);
    CONTINUE WHEN v_late < 0 OR v_late >= 90;
    -- Opened today and closed again by hand: the owner knows.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM store_status_log l
       WHERE l.store_id = r.id AND l.new_status IN ('open', 'force_open')
         AND l.created_at BETWEEN v_open_at - interval '3 hours' AND p_now);

    IF v_late >= 60 THEN
      PERFORM enqueue_alert(
        p_event_type => 'store_not_open', p_severity => 'warn',
        p_title => 'Κατάστημα κλειστό στην ώρα του',
        p_body => r.name || ' έπρεπε να ανοίξει στις ' || v_open || ' και είναι ακόμα κλειστό στο Fresh2GO.',
        p_data => jsonb_build_object('store_id', r.id, 'store_name', r.name),
        p_dedupe_key => 'store-not-open:' || r.id || ':' || v_date);
      CONTINUE;
    END IF;

    v_step := CASE WHEN v_late < 30 THEN 1 ELSE 2 END;
    INSERT INTO push_outbox (user_id, app, title, body, data, dedupe_key)
    SELECT r.owner_id, 'store',
           CASE v_step WHEN 1 THEN 'Ώρα να ανοίξεις' ELSE 'Ακόμα κλειστό στο Fresh2GO' END,
           CASE v_step
             WHEN 1 THEN 'Το ωράριό σου λέει ' || v_open || '. Πάτα εδώ και άνοιξε το ' || r.name || ' για παραγγελίες.'
             ELSE 'Οι πελάτες βλέπουν το ' || r.name || ' κλειστό από τις ' || v_open || '. Πάτα εδώ για να ανοίξεις.'
           END,
           jsonb_build_object('type', 'open_reminder', 'store_id', r.id),
           'open-reminder:' || r.id || ':' || v_date || ':' || v_step
     WHERE EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = r.owner_id AND t.app = 'store')
    ON CONFLICT (dedupe_key) DO NOTHING;
    IF FOUND THEN v_count := v_count + 1; END IF;
  END LOOP;
  RETURN v_count;
END
$fn$;

-- 3. Allergens: when the store last checked them. NULL = not checked yet; a date with an empty list = none.
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS allergens_confirmed_at timestamptz;
COMMENT ON COLUMN public.menu_items.allergens_confirmed_at IS 'When the store confirmed this dish''s allergens. NULL: not checked yet. Set with an empty allergens list: none of the 14.';

-- 4. Names of store owners, names and emails of drivers: for admins only (any signed-in user could read them).
CREATE OR REPLACE FUNCTION public.admin_list_call_roles()
RETURNS TABLE(kind text, id uuid, label text, sublabel text, call_role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT 'store'::text, s.id, s.name,
         COALESCE((SELECT p.full_name FROM public.profiles p WHERE p.user_id = s.owner_id LIMIT 1), ''),
         COALESCE(s.store_role, 'standard')
  FROM public.stores s
  WHERE public.has_role(auth.uid(), 'admin')
  UNION ALL
  SELECT 'driver', dp.user_id,
         COALESCE(p.full_name, '(χωρίς όνομα)'),
         COALESCE((SELECT u.email FROM auth.users u WHERE u.id = dp.user_id), ''),
         COALESCE(dp.call_role, 'standard')
  FROM public.driver_profiles dp
  LEFT JOIN public.profiles p ON p.user_id = dp.user_id
  WHERE public.has_role(auth.uid(), 'admin');
$fn$;
