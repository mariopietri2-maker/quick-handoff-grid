-- Tips belong to the store when the store delivers.
-- Card orders: the platform collected the tip, so credit it to the store
-- wallet as its own ledger line (type 'tip'), separate from the food share,
-- so statements and invoices can show it as a tip.
-- Cash orders delivered by the store: the store already holds the tip.
CREATE OR REPLACE FUNCTION public.credit_store_wallet_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_amount numeric;
  v_is_cash boolean := COALESCE(NEW.payment_method, 'card') = 'cash';
  v_owed numeric;
  v_tip numeric := ROUND(COALESCE(NEW.tip_amount, 0), 2);
BEGIN
  IF NEW.status::text <> 'delivered' THEN RETURN NEW; END IF;
  IF OLD.status::text = 'delivered' THEN RETURN NEW; END IF;
  IF NEW.store_id IS NULL THEN RETURN NEW; END IF;

  -- Card tip → store (store delivered). Idempotent on its own line.
  IF NOT v_is_cash AND NEW.driver_id IS NULL AND v_tip > 0
     AND NOT EXISTS (SELECT 1 FROM public.store_wallet_ledger
                     WHERE order_id = NEW.id AND type = 'tip') THEN
    INSERT INTO public.store_wallets (store_id, available_balance, pending_balance, lifetime_earnings)
    VALUES (NEW.store_id, v_tip, 0, v_tip)
    ON CONFLICT (store_id) DO UPDATE
      SET available_balance = public.store_wallets.available_balance + v_tip,
          lifetime_earnings = public.store_wallets.lifetime_earnings + v_tip,
          updated_at = now();
    INSERT INTO public.store_wallet_ledger (store_id, order_id, type, amount, description)
    VALUES (NEW.store_id, NEW.id, 'tip', v_tip, 'Φιλοδώρημα πελάτη (κάρτα)');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.store_wallet_ledger swl
    WHERE swl.order_id = NEW.id AND swl.type IN ('order_earning', 'commission_due')
  ) THEN RETURN NEW; END IF;

  IF v_is_cash AND NEW.driver_id IS NULL THEN
    v_owed := ROUND(GREATEST(COALESCE(NEW.total_amount, 0) - COALESCE(NEW.store_charge, 0), 0), 2);
    IF v_owed <= 0 THEN RETURN NEW; END IF;
    INSERT INTO public.store_wallets (store_id, available_balance, pending_balance, lifetime_earnings)
    VALUES (NEW.store_id, -v_owed, 0, 0)
    ON CONFLICT (store_id) DO UPDATE
      SET available_balance = public.store_wallets.available_balance - v_owed,
          updated_at = now();
    INSERT INTO public.store_wallet_ledger (store_id, order_id, type, amount, description)
    VALUES (NEW.store_id, NEW.id, 'commission_due', -v_owed,
            'Προμήθεια Fresh2GO (μετρητά στο κατάστημα)');
    RETURN NEW;
  END IF;

  v_amount := COALESCE(NEW.store_charge, 0);
  IF v_amount <= 0 THEN RETURN NEW; END IF;

  INSERT INTO public.store_wallets (store_id, available_balance, pending_balance, lifetime_earnings)
  VALUES (NEW.store_id, v_amount, 0, v_amount)
  ON CONFLICT (store_id) DO UPDATE
    SET available_balance = public.store_wallets.available_balance + v_amount,
        lifetime_earnings = public.store_wallets.lifetime_earnings + v_amount,
        updated_at = now();

  INSERT INTO public.store_wallet_ledger (store_id, order_id, type, amount, description)
  VALUES (
    NEW.store_id, NEW.id, 'order_earning', v_amount,
    CASE WHEN v_is_cash THEN 'Μερίδιο καταστήματος (μετρητά μέσω οδηγού)'
         ELSE 'Μερίδιο καταστήματος (κάρτα)' END
  );

  RETURN NEW;
END;
$function$;

-- Backfill: delivered, store-delivered card orders with a tip not yet credited.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT o.id, o.store_id, ROUND(o.tip_amount, 2) AS tip
    FROM public.orders o
    WHERE o.status::text = 'delivered'
      AND COALESCE(o.payment_method, 'card') <> 'cash'
      AND o.driver_id IS NULL AND o.store_id IS NOT NULL
      AND COALESCE(o.tip_amount, 0) > 0
      AND NOT EXISTS (SELECT 1 FROM public.store_wallet_ledger l WHERE l.order_id = o.id AND l.type = 'tip')
  LOOP
    INSERT INTO public.store_wallets (store_id, available_balance, pending_balance, lifetime_earnings)
    VALUES (r.store_id, r.tip, 0, r.tip)
    ON CONFLICT (store_id) DO UPDATE
      SET available_balance = public.store_wallets.available_balance + r.tip,
          lifetime_earnings = public.store_wallets.lifetime_earnings + r.tip,
          updated_at = now();
    INSERT INTO public.store_wallet_ledger (store_id, order_id, type, amount, description)
    VALUES (r.store_id, r.id, 'tip', r.tip, 'Φιλοδώρημα πελάτη (κάρτα)');
  END LOOP;
END $$;
