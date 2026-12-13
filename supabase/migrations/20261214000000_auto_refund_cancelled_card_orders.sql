-- Auto-enqueue a card refund whenever a paid card order is cancelled
-- (admin, store, or system), if one has not already been issued.
CREATE OR REPLACE FUNCTION public.auto_refund_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric;
BEGIN
  IF NEW.status IS DISTINCT FROM 'cancelled'::order_status THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'cancelled'::order_status THEN
    RETURN NEW;
  END IF;
  IF NEW.payment_method IS DISTINCT FROM 'card' THEN
    RETURN NEW;
  END IF;
  IF NEW.stripe_payment_intent_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_amount := GREATEST(0, COALESCE(NEW.total_amount, 0) - COALESCE(NEW.refunded_amount, 0));
  IF v_amount <= 0 THEN
    RETURN NEW;
  END IF;

  -- Skip if a refund row already exists for this order
  IF EXISTS (SELECT 1 FROM public.refunds WHERE order_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.refunds (
    order_id, customer_id, amount, reason, refund_type, notes, issued_by,
    status, stripe_payment_intent_id, stripe_env
  ) VALUES (
    NEW.id, NEW.customer_id, v_amount,
    'Auto-refund on cancel', 'original_payment',
    'Triggered by status → cancelled', NULL,
    'pending', NEW.stripe_payment_intent_id,
    COALESCE(NEW.stripe_environment, 'live')
  );

  UPDATE public.orders
    SET refunded_amount = COALESCE(refunded_amount, 0) + v_amount
    WHERE id = NEW.id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_refund_on_cancel ON public.orders;
CREATE TRIGGER trg_auto_refund_on_cancel
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_refund_on_cancel();
