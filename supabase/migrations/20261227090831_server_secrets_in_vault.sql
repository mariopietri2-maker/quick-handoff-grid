-- Applied, but not used: replaced by keys the push function makes for itself (see supabase/pending).
-- Kept so the repo matches the database; both functions go away with the next clean-up.
CREATE OR REPLACE FUNCTION public.get_server_secret(p_name text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $fn$
  SELECT s.decrypted_secret
    FROM vault.decrypted_secrets s
   WHERE s.name = p_name
     AND p_name IN ('cron_secret', 'vapid_private_key', 'envelope_key')
   LIMIT 1
$fn$;

CREATE OR REPLACE FUNCTION public.set_server_secret(p_name text, p_value text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE v_id uuid;
BEGIN
  IF p_name NOT IN ('cron_secret', 'vapid_private_key', 'envelope_key') OR coalesce(length(p_value), 0) < 4 THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  SELECT s.id INTO v_id FROM vault.secrets s WHERE s.name = p_name;
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(p_value, p_name);
  ELSE
    PERFORM vault.update_secret(v_id, p_value);
  END IF;
END
$fn$;

REVOKE ALL ON FUNCTION public.get_server_secret(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_server_secret(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_server_secret(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_server_secret(text, text) TO service_role;
