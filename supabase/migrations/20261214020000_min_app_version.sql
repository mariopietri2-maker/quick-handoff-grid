-- Block orders from customer apps older than the minimum version.
-- Client prefixes notes with "APPVER:<versionCode>\n".
-- Missing or too-low version is rejected.
CREATE OR REPLACE FUNCTION public.orders_min_version_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min int;
  v_ver int;
  v_notes text;
BEGIN
  SELECT COALESCE(min_customer_version_code, 0) INTO v_min
  FROM public.platform_settings WHERE id = 1;
  IF v_min <= 0 THEN
    RETURN NEW;
  END IF;

  v_notes := COALESCE(NEW.notes, '');
  IF v_notes LIKE 'APPVER:%' THEN
    v_ver := NULLIF(substring(v_notes from 'APPVER:([0-9]+)'), '')::int;
  ELSE
    v_ver := 0;
  END IF;

  IF COALESCE(v_ver, 0) < v_min THEN
    RAISE EXCEPTION 'Απαιτείται ενημέρωση της εφαρμογής. Ενημέρωσε από το Play Store για να παραγγείλεις.';
  END IF;

  -- Strip the version prefix so it doesn't appear on receipts
  IF v_notes LIKE 'APPVER:%' THEN
    NEW.notes := NULLIF(trim(substring(v_notes from 'APPVER:[0-9]+\s*(.*)')), '');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_min_version ON public.orders;
CREATE TRIGGER trg_orders_min_version
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_min_version_guard();

-- Set minimum to current (7250000). Raise this when you want to force updates.
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS min_customer_version_code int NOT NULL DEFAULT 7250000;
