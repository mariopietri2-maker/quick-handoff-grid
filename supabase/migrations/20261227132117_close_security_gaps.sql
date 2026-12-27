-- 1. Orders of stores that deliver themselves are never open to drivers. Any account can switch itself to
--    "driver" (the driver app does that at sign-up), so the driver role alone must not show live orders.
ALTER POLICY "Drivers can view unassigned orders" ON public.orders
  USING (driver_id IS NULL
    AND status = ANY (ARRAY['placed'::order_status, 'accepted'::order_status, 'preparing'::order_status, 'ready'::order_status])
    AND has_role(auth.uid(), 'driver'::app_role)
    AND EXISTS (SELECT 1 FROM public.driver_profiles dp WHERE dp.user_id = auth.uid() AND dp.is_active)
    AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id = orders.store_id AND s.fulfilment_mode = 'platform'));

CREATE OR REPLACE FUNCTION public.guard_driver_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.driver_id IS NOT NULL AND NEW.driver_id IS DISTINCT FROM OLD.driver_id
     AND auth.uid() IS NOT NULL AND NOT is_support_or_admin(auth.uid())
     AND EXISTS (SELECT 1 FROM stores s WHERE s.id = NEW.store_id AND s.fulfilment_mode IS DISTINCT FROM 'platform') THEN
    RAISE EXCEPTION 'Το κατάστημα παραδίδει μόνο του αυτή την παραγγελία';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.guard_driver_assignment() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_guard_driver_assignment BEFORE UPDATE OF driver_id ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_driver_assignment();

-- 2. Own profile: a customer could lift their own block, or point the profile at another Stripe customer.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF current_setting('app.bypass_role_protect', true) = '1' THEN
      RETURN NEW;
    END IF;
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Only admins can change profile role';
    END IF;
  END IF;
  IF auth.uid() IS NOT NULL AND NOT public.is_support_or_admin(auth.uid())
     AND (NEW.order_blocked IS DISTINCT FROM OLD.order_blocked
          OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
          OR (NEW.phone_verified IS TRUE AND OLD.phone_verified IS NOT TRUE)) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN NEW;
END;
$fn$;

-- 3. Password reset: tries are counted before the code is compared, so many tries at once cannot slip through.
CREATE OR REPLACE FUNCTION public.take_password_reset_try(p_email text)
RETURNS TABLE(id uuid, user_id uuid, code_hash text, attempts integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  UPDATE password_reset_otps o SET attempts = o.attempts + 1
   WHERE o.id = (SELECT x.id FROM password_reset_otps x
                  WHERE x.email = p_email AND x.consumed_at IS NULL AND x.expires_at > now()
                  ORDER BY x.created_at DESC LIMIT 1)
     AND o.attempts < 8
  RETURNING o.id, o.user_id, o.code_hash, o.attempts
$fn$;
REVOKE ALL ON FUNCTION public.take_password_reset_try(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_password_reset_try(text) TO service_role;
