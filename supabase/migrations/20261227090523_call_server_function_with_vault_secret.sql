-- The scheduled jobs carry the database's secret key in their text. The server functions they call
-- only need the job password (CRON_SECRET). Keep that single value in the Vault and call the
-- functions through one helper, so no job or function has to contain a key.
-- (The jobs move over once the Vault value and the CRON_SECRET setting are the same.)
DO $do$
DECLARE v text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_secret') THEN
    SELECT (regexp_match(p.prosrc, '''X-Cron-Secret''\s*,\s*''([0-9a-f]{40,})'''))[1] INTO v
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'request_send_push_drain';
    IF v IS NULL THEN
      RAISE NOTICE 'cron secret not found: add it to the Vault by hand as cron_secret';
    ELSE
      PERFORM vault.create_secret(v, 'cron_secret',
        'Password the scheduled jobs send to the server functions. Same value as the Edge Function secret CRON_SECRET.');
    END IF;
  END IF;
END $do$;

CREATE OR REPLACE FUNCTION public.call_server_function(p_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v_secret text;
  v_id bigint;
BEGIN
  IF p_name !~ '^[a-z0-9-]+$' THEN
    RAISE EXCEPTION 'bad function name';
  END IF;
  SELECT s.decrypted_secret INTO v_secret FROM vault.decrypted_secrets s WHERE s.name = 'cron_secret' LIMIT 1;
  IF v_secret IS NULL THEN
    RAISE EXCEPTION 'cron_secret is missing from the Vault';
  END IF;
  SELECT net.http_post(
    url := 'https://ojkesspghyqmjmupybva.supabase.co/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Cron-Secret', v_secret),
    body := coalesce(p_body, '{}'::jsonb),
    timeout_milliseconds := p_timeout_ms
  ) INTO v_id;
  RETURN v_id;
END
$fn$;

REVOKE ALL ON FUNCTION public.call_server_function(text, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_server_function(text, jsonb, integer) TO service_role;
