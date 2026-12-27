-- Stores never open by themselves (owner's rule), and they often open hours after their posted time.
-- At the posted opening time a store that is still closed gets one notification, and one more
-- 30 minutes later. After 60 minutes the admin panel shows an alert (panel only, no phone notification).
-- Stores only: customers never get anything from this.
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

REVOKE ALL ON FUNCTION public.remind_stores_to_open(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remind_stores_to_open(timestamptz) TO service_role;

SELECT cron.schedule('remind-stores-to-open', '*/5 * * * *', 'select public.remind_stores_to_open()');
