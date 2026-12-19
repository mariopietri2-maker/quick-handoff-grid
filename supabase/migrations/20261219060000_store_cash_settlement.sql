-- Store wallet on delivery. Card: Fresh2GO collected the money (Stripe) and owes
-- the store its share -> credit store_keeps (unchanged). Cash collected by the
-- store's own courier (no Fresh2GO driver): the store already holds all the cash,
-- so nothing is owed to it; instead it owes Fresh2GO the commission -> debit.
-- Cash collected by a Fresh2GO driver keeps the old behaviour (driver cash debt).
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
BEGIN
  IF NEW.status::text <> 'delivered' THEN RETURN NEW; END IF;
  IF OLD.status::text = 'delivered' THEN RETURN NEW; END IF;
  IF NEW.store_id IS NULL THEN RETURN NEW; END IF;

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
