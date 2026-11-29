-- Instant card refund when an order is cancelled.
-- Covers customer, store, and admin cancel paths.
-- Enqueues original_payment refund if not already queued, then kicks process-refunds immediately.

CREATE OR REPLACE FUNCTION public.enqueue_card_refund_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric;
  v_existing uuid;
BEGIN
  -- Only when status just became cancelled
  IF NEW.status IS DISTINCT FROM 'cancelled' OR OLD.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  -- Only paid card orders with a Stripe payment intent
  IF COALESCE(NEW.payment_method, '') <> 'card' THEN
    RETURN NEW;
  END IF;
  IF NEW.stripe_payment_intent_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Skip if a refund for this order is already pending or completed
  SELECT id INTO v_existing
  FROM public.refunds
  WHERE order_id = NEW.id
    AND refund_type = 'original_payment'
    AND status IN ('pending', 'processing', 'completed')
  LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN NEW;
  END IF;

  v_amount := GREATEST(0, COALESCE(NEW.total_amount, 0) - COALESCE(NEW.refunded_amount, 0));
  IF v_amount <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.refunds (
    order_id, customer_id, amount, reason, refund_type, notes, issued_by,
    status, stripe_payment_intent_id, stripe_env
  ) VALUES (
    NEW.id, NEW.customer_id, v_amount,
    'Auto-refund on cancel', 'original_payment',
    'Triggered on order cancel', auth.uid(),
    'pending', NEW.stripe_payment_intent_id,
    COALESCE(NEW.stripe_environment, 'live')
  );

  UPDATE public.orders
  SET refunded_amount = COALESCE(refunded_amount, 0) + v_amount,
      updated_at = now()
  WHERE id = NEW.id;

  -- Kick the refund processor immediately (best-effort)
  BEGIN
    PERFORM net.http_post(
      url := 'https://ojkesspghyqmjmupybva.supabase.co/functions/v1/process-refunds',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Cron-Secret', coalesce(current_setting('app.settings.cron_secret', true), '')
      ),
      body := '{"limit":5,"source":"cancel-trigger"}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    -- Cron will still pick it up within 60s
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enqueue_card_refund_on_cancel ON public.orders;
CREATE TRIGGER trg_enqueue_card_refund_on_cancel
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_card_refund_on_cancel();
