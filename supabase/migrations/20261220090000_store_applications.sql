-- Store partner applications from the website ("Γίνε συνεργάτης").
CREATE TABLE IF NOT EXISTS public.store_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_name text NOT NULL,
  category text,
  address text NOT NULL,
  contact_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  afm text,
  self_delivery boolean NOT NULL DEFAULT true,
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reject_reason text,
  store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_applications_status_idx ON public.store_applications(status, created_at DESC);

ALTER TABLE public.store_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage store applications" ON public.store_applications;
CREATE POLICY "Admins manage store applications" ON public.store_applications
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Public submit: validated, rate-limited, alerts the owner.
CREATE OR REPLACE FUNCTION public.submit_store_application(
  p_shop_name text, p_category text, p_address text, p_contact_name text,
  p_phone text, p_email text, p_afm text DEFAULT NULL,
  p_self_delivery boolean DEFAULT true, p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
  v_email text := lower(btrim(coalesce(p_email,'')));
  v_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
  v_afm text := nullif(regexp_replace(coalesce(p_afm,''), '[^0-9]', '', 'g'), '');
BEGIN
  IF length(btrim(coalesce(p_shop_name,''))) < 2 OR length(p_shop_name) > 120 THEN
    RAISE EXCEPTION 'Συμπλήρωσε το όνομα του καταστήματος';
  END IF;
  IF length(btrim(coalesce(p_address,''))) < 5 OR length(p_address) > 200 THEN
    RAISE EXCEPTION 'Συμπλήρωσε τη διεύθυνση';
  END IF;
  IF length(btrim(coalesce(p_contact_name,''))) < 2 OR length(p_contact_name) > 120 THEN
    RAISE EXCEPTION 'Συμπλήρωσε το όνομα υπευθύνου';
  END IF;
  IF length(v_phone) < 10 OR length(v_phone) > 15 THEN
    RAISE EXCEPTION 'Μη έγκυρο τηλέφωνο';
  END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(v_email) > 200 THEN
    RAISE EXCEPTION 'Μη έγκυρο email';
  END IF;
  IF v_afm IS NOT NULL AND length(v_afm) <> 9 THEN
    RAISE EXCEPTION 'Το ΑΦΜ πρέπει να έχει 9 ψηφία';
  END IF;
  IF (SELECT count(*) FROM store_applications
      WHERE (email = v_email OR phone = v_phone) AND created_at > now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'Έχουμε ήδη την αίτησή σου. Θα επικοινωνήσουμε σύντομα.';
  END IF;
  IF (SELECT count(*) FROM store_applications WHERE created_at > now() - interval '1 hour') >= 30 THEN
    RAISE EXCEPTION 'Δοκίμασε ξανά σε λίγο';
  END IF;

  INSERT INTO store_applications(shop_name, category, address, contact_name, phone, email, afm, self_delivery, notes)
  VALUES (btrim(p_shop_name), nullif(btrim(left(coalesce(p_category,''),80)),''), btrim(p_address),
          btrim(p_contact_name), v_phone, v_email, v_afm, coalesce(p_self_delivery,true),
          nullif(btrim(left(coalesce(p_notes,''),1000)),''))
  RETURNING id INTO v_id;

  PERFORM enqueue_alert(
    p_event_type => 'store_application',
    p_severity   => 'warn',
    p_title      => 'Νέα αίτηση καταστήματος',
    p_body       => btrim(p_shop_name) || ' · ' || btrim(p_contact_name) || ' · ' || v_phone,
    p_data       => jsonb_build_object('application_id', v_id),
    p_dedupe_key => 'store_application:' || v_id::text
  );
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.submit_store_application(text,text,text,text,text,text,text,boolean,text) FROM public;
GRANT EXECUTE ON FUNCTION public.submit_store_application(text,text,text,text,text,text,text,boolean,text) TO anon, authenticated;

-- Admin reject.
CREATE OR REPLACE FUNCTION public.admin_reject_store_application(p_id uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE store_applications SET status='rejected', reject_reason=p_reason, reviewed_by=auth.uid(), reviewed_at=now()
  WHERE id=p_id AND status='pending';
END $$;
REVOKE ALL ON FUNCTION public.admin_reject_store_application(uuid,text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_reject_store_application(uuid,text) TO authenticated;

-- Service-role lookup used by approve-store-application.
CREATE OR REPLACE FUNCTION public._auth_user_id_by_email(p_email text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(btrim(p_email)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public._auth_user_id_by_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._auth_user_id_by_email(text) TO service_role;
