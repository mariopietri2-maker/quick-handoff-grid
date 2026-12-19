-- Automatic store payouts through Stripe Connect (Express accounts).
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS stripe_account_id text,
  ADD COLUMN IF NOT EXISTS stripe_payouts_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_details_submitted boolean NOT NULL DEFAULT false;

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS store_auto_payouts_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS store_payout_min numeric NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS public.store_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'eur',
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'paid', 'failed')),
  stripe_transfer_id text,
  period_key text NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, period_key)
);
ALTER TABLE public.store_payouts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owners see own store payouts" ON public.store_payouts;
CREATE POLICY "Owners see own store payouts" ON public.store_payouts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.owner_id = auth.uid()));
DROP POLICY IF EXISTS "Admins see all store payouts" ON public.store_payouts;
CREATE POLICY "Admins see all store payouts" ON public.store_payouts FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE ON public.store_payouts FROM anon, authenticated;

-- Step 1: reserve the whole available balance (wallet debited first, so a
-- retry can never pay twice). Returns NULL when below the minimum.
CREATE OR REPLACE FUNCTION public.begin_store_payout(p_store_id uuid, p_period text)
 RETURNS TABLE(payout_id uuid, amount numeric)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_bal numeric;
  v_min numeric;
  v_id uuid;
BEGIN
  SELECT COALESCE(store_payout_min, 10) INTO v_min FROM platform_settings WHERE id = 1;
  SELECT available_balance INTO v_bal FROM store_wallets WHERE store_id = p_store_id FOR UPDATE;
  v_bal := ROUND(COALESCE(v_bal, 0), 2);
  IF v_bal < GREATEST(v_min, 1) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM store_payouts WHERE store_id = p_store_id AND period_key = p_period) THEN RETURN; END IF;

  INSERT INTO store_payouts (store_id, amount, period_key) VALUES (p_store_id, v_bal, p_period) RETURNING id INTO v_id;
  UPDATE store_wallets SET available_balance = available_balance - v_bal, updated_at = now() WHERE store_id = p_store_id;
  INSERT INTO store_wallet_ledger (store_id, type, amount, description)
  VALUES (p_store_id, 'payout', -v_bal, 'Αυτόματη πληρωμή Stripe (' || p_period || ')');
  payout_id := v_id; amount := v_bal;
  RETURN NEXT;
END;
$$;

-- Step 2a: Stripe transfer created.
CREATE OR REPLACE FUNCTION public.finish_store_payout(p_payout_id uuid, p_transfer_id text)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  UPDATE store_payouts SET status = 'paid', stripe_transfer_id = p_transfer_id, error = NULL, updated_at = now()
   WHERE id = p_payout_id AND status = 'processing';
$$;

-- Step 2b: Stripe refused -> money goes back to the store wallet.
CREATE OR REPLACE FUNCTION public.fail_store_payout(p_payout_id uuid, p_error text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE r store_payouts%ROWTYPE;
BEGIN
  SELECT * INTO r FROM store_payouts WHERE id = p_payout_id AND status = 'processing' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE store_payouts SET status = 'failed', error = left(p_error, 500), updated_at = now() WHERE id = r.id;
  UPDATE store_wallets SET available_balance = available_balance + r.amount, updated_at = now() WHERE store_id = r.store_id;
  INSERT INTO store_wallet_ledger (store_id, type, amount, description)
  VALUES (r.store_id, 'payout_reversed', r.amount, 'Επιστροφή: η πληρωμή Stripe δεν ολοκληρώθηκε');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.begin_store_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finish_store_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fail_store_payout(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_store_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_store_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_store_payout(uuid, text) TO service_role;

-- Only the backend (Stripe onboarding) may set where a store's money goes.
CREATE OR REPLACE FUNCTION public.guard_store_stripe_columns()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  -- SECURITY INVOKER on purpose: current_user is the caller (authenticated /
  -- service_role), so store owners are blocked and the backend is allowed.
  IF (NEW.stripe_account_id IS DISTINCT FROM OLD.stripe_account_id
      OR NEW.stripe_payouts_enabled IS DISTINCT FROM OLD.stripe_payouts_enabled
      OR NEW.stripe_details_submitted IS DISTINCT FROM OLD.stripe_details_submitted)
     AND current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Stripe payout settings can only be changed through Stripe onboarding';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_store_stripe_columns ON public.stores;
CREATE TRIGGER trg_guard_store_stripe_columns BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.guard_store_stripe_columns();
