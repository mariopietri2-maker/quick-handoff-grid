-- Card refunds: correct amounts, no refunds for never-charged orders, no false
-- "refund failed" pushes, and refunded_amount that reflects real money.
--
-- Fixes:
--  R1  cancel refund used total_amount only → delivery fee + tip were never refunded
--  R2  two AFTER UPDATE triggers both enqueued a refund on cancel (duplicate path)
--  R3  refunds were enqueued for orders that were never charged → bogus failed rows
--      and a "Η επιστροφή χρημάτων απέτυχε" push to customers who paid nothing
--  R4  a failed refund still counted in orders.refunded_amount
--  R5  "already refunded" (e.g. refunded in the Stripe dashboard) became a failure
--  R6  manual card refunds were capped at total_amount (fee/tip not refundable)

-- What the customer was actually charged for an order, in euros.
CREATE OR REPLACE FUNCTION public.order_charged_amount(o public.orders)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT ROUND(
    COALESCE(
      o.paid_amount_cents::numeric / 100,
      o.expected_charge_cents::numeric / 100,
      COALESCE(o.total_amount, 0) + COALESCE(o.delivery_fee, 0) + COALESCE(o.tip_amount, 0)
    ), 2);
$$;

-- R2: keep a single cancel→refund trigger.
DROP TRIGGER IF EXISTS trg_auto_refund_on_cancel ON public.orders;

-- R1 + R3: refund the full charged amount, and only when the order was actually paid.
-- (A card order cancelled while still 'pending' was never charged. If Stripe charges it
--  afterwards, payments-webhook refunds it — see markOrderPaid.)
CREATE OR REPLACE FUNCTION public.enqueue_card_refund_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_amount numeric;
BEGIN
  IF NEW.status IS DISTINCT FROM 'cancelled' OR OLD.status = 'cancelled' THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.payment_method, '') <> 'card' OR NEW.stripe_payment_intent_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- Never charged: the order was cancelled before payment completed.
  IF OLD.status = 'pending'
     AND COALESCE(NEW.payment_status, '') <> 'paid'
     AND NEW.paid_amount_cents IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.refunds
    WHERE order_id = NEW.id
      AND refund_type = 'original_payment'
      AND status IN ('pending', 'processing', 'completed', 'succeeded')
  ) THEN
    RETURN NEW;
  END IF;

  v_amount := GREATEST(0, public.order_charged_amount(NEW) - COALESCE(NEW.refunded_amount, 0));
  IF v_amount <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.refunds (
    order_id, customer_id, amount, reason, refund_type, notes, issued_by,
    status, stripe_payment_intent_id, stripe_env
  ) VALUES (
    NEW.id, NEW.customer_id, v_amount,
    'Auto-refund on cancel', 'original_payment',
    'Triggered on order cancel', COALESCE(auth.uid(), NEW.customer_id),
    'pending', NEW.stripe_payment_intent_id,
    COALESCE(NEW.stripe_environment, 'live')
  );

  UPDATE public.orders
  SET refunded_amount = COALESCE(refunded_amount, 0) + v_amount,
      updated_at = now()
  WHERE id = NEW.id;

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
    NULL; -- cron picks it up within 60s
  END;

  RETURN NEW;
END;
$function$;

-- R4 + R5: a failed card refund gives its amount back to refunded_amount, and
-- "nothing to refund" outcomes don't tell the customer their refund failed.
CREATE OR REPLACE FUNCTION public.complete_card_refund(
  p_refund_id uuid,
  p_stripe_refund_id text,
  p_succeeded boolean,
  p_error text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_customer uuid;
  v_amount numeric;
  v_order uuid;
  v_quiet boolean := COALESCE(p_error, '') ~* '(never charged|nothing to refund|does not have a successful charge)';
BEGIN
  IF p_succeeded THEN
    IF EXISTS (SELECT 1 FROM public.refunds WHERE id = p_refund_id AND status = 'succeeded') THEN
      RETURN;
    END IF;
    UPDATE public.refunds
    SET status = 'succeeded',
        stripe_refund_id = COALESCE(p_stripe_refund_id, stripe_refund_id),
        failure_message = NULL,
        processed_at = now()
    WHERE id = p_refund_id;
  ELSE
    IF EXISTS (SELECT 1 FROM public.refunds WHERE id = p_refund_id AND status = 'failed') THEN
      RETURN;
    END IF;
    UPDATE public.refunds
    SET status = 'failed',
        failure_message = LEFT(COALESCE(p_error, 'Unknown error'), 500),
        processed_at = now()
    WHERE id = p_refund_id;
  END IF;

  SELECT o.customer_id, r.amount, r.order_id
    INTO v_customer, v_amount, v_order
    FROM public.refunds r
    JOIN public.orders o ON o.id = r.order_id
   WHERE r.id = p_refund_id;

  -- No money moved → don't count it as refunded.
  IF NOT p_succeeded AND v_order IS NOT NULL THEN
    UPDATE public.orders
    SET refunded_amount = GREATEST(0, COALESCE(refunded_amount, 0) - COALESCE(v_amount, 0)),
        updated_at = now()
    WHERE id = v_order;
  END IF;

  IF v_customer IS NULL OR (NOT p_succeeded AND v_quiet) THEN
    RETURN;
  END IF;

  IF p_succeeded THEN
    INSERT INTO public.push_outbox (user_id, app, title, body, data)
    VALUES (
      v_customer, 'customer', 'Επιστροφή χρημάτων',
      'Επιστράφηκαν ' || to_char(v_amount, 'FM9990.00') || ' € στην κάρτα σου. Μπορεί να χρειαστούν 2-5 εργάσιμες ημέρες.',
      jsonb_build_object('type', 'refund', 'refund_id', p_refund_id, 'amount', v_amount, 'status', 'succeeded')
    );
  ELSE
    INSERT INTO public.push_outbox (user_id, app, title, body, data)
    VALUES (
      v_customer, 'customer', 'Η επιστροφή χρημάτων απέτυχε',
      'Η επιστροφή για την παραγγελία σου δεν ολοκληρώθηκε. Επικοινώνησε μαζί μας για να το διορθώσουμε.',
      jsonb_build_object('type', 'refund', 'refund_id', p_refund_id, 'amount', v_amount, 'status', 'failed')
    );
  END IF;
END;
$function$;

-- R6: manual refunds are capped at what was charged (incl. delivery fee + tip).
CREATE OR REPLACE FUNCTION public.refund_order(
  p_order_id uuid,
  p_amount numeric,
  p_reason text,
  p_refund_type text DEFAULT 'wallet_credit'::text,
  p_notes text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order orders%ROWTYPE;
  v_refund_id uuid;
  v_amount numeric;
BEGIN
  IF NOT is_support_or_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only support or admin can issue refunds';
  END IF;

  v_amount := ROUND(COALESCE(p_amount, 0)::numeric, 2);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be positive';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  IF (COALESCE(v_order.refunded_amount, 0) + v_amount) > public.order_charged_amount(v_order) THEN
    RAISE EXCEPTION 'Refund exceeds order total';
  END IF;

  IF COALESCE(p_refund_type, 'wallet_credit') = 'original_payment' THEN
    IF COALESCE(v_order.payment_method, 'cash') != 'card' THEN
      RAISE EXCEPTION 'This order was not paid by card';
    END IF;
    IF v_order.status = 'pending' THEN
      RAISE EXCEPTION 'Order was never paid';
    END IF;
    IF v_order.stripe_payment_intent_id IS NULL THEN
      RAISE EXCEPTION 'No Stripe payment found for this order - use wallet credit instead';
    END IF;

    INSERT INTO refunds (
      order_id, customer_id, amount, reason, refund_type, notes, issued_by,
      status, stripe_payment_intent_id, stripe_env
    )
    VALUES (
      p_order_id, v_order.customer_id, v_amount, p_reason, 'original_payment', p_notes, auth.uid(),
      'pending', v_order.stripe_payment_intent_id,
      COALESCE(v_order.stripe_environment, 'live')
    )
    RETURNING id INTO v_refund_id;

    UPDATE orders
    SET refunded_amount = COALESCE(refunded_amount, 0) + v_amount,
        refund_reason = COALESCE(p_reason, refund_reason),
        updated_at = now()
    WHERE id = p_order_id;

    IF has_role(auth.uid(), 'admin') THEN
      PERFORM log_admin_action(
        'refund_order', 'order', p_order_id::text,
        'Card refund queued ' || v_amount || ' (' || COALESCE(p_reason, 'no reason') || ')',
        jsonb_build_object('amount', v_amount, 'type', 'original_payment', 'refund_id', v_refund_id)
      );
    END IF;

    RETURN v_refund_id;
  END IF;

  INSERT INTO refunds (order_id, customer_id, amount, reason, refund_type, notes, issued_by)
  VALUES (p_order_id, v_order.customer_id, v_amount, p_reason, p_refund_type, p_notes, auth.uid())
  RETURNING id INTO v_refund_id;

  UPDATE orders
  SET refunded_amount = COALESCE(refunded_amount, 0) + v_amount,
      refund_reason = COALESCE(p_reason, refund_reason),
      updated_at = now()
  WHERE id = p_order_id;

  IF COALESCE(p_refund_type, 'wallet_credit') = 'wallet_credit' THEN
    INSERT INTO customer_wallets (user_id, balance, lifetime_credit)
    VALUES (v_order.customer_id, v_amount, v_amount)
    ON CONFLICT (user_id) DO UPDATE
      SET balance = customer_wallets.balance + v_amount,
          lifetime_credit = customer_wallets.lifetime_credit + v_amount,
          updated_at = now();

    INSERT INTO customer_wallet_ledger (user_id, order_id, type, amount, description)
    VALUES (v_order.customer_id, p_order_id, 'refund_credit', v_amount,
            COALESCE(NULLIF(p_reason, ''), 'Order refund'));
  END IF;

  UPDATE refunds SET status = 'completed', processed_at = now() WHERE id = v_refund_id;

  IF has_role(auth.uid(), 'admin') THEN
    PERFORM log_admin_action(
      'refund_order', 'order', p_order_id::text,
      'Refunded ' || v_amount || ' (' || COALESCE(p_reason, 'no reason') || ')',
      jsonb_build_object('amount', v_amount, 'type', p_refund_type, 'refund_id', v_refund_id)
    );
  END IF;

  RETURN v_refund_id;
END;
$function$;

-- Data repair: failed refunds for payments that were never charged moved no money,
-- so they must not count as refunded on the order.
UPDATE public.orders o
SET refunded_amount = GREATEST(0, COALESCE(o.refunded_amount, 0) - f.amt)
FROM (
  SELECT order_id, SUM(amount) AS amt
  FROM public.refunds
  WHERE status = 'failed'
    AND refund_type = 'original_payment'
    AND failure_message ~* '(never charged|nothing to refund|does not have a successful charge)'
  GROUP BY order_id
) f
WHERE o.id = f.order_id;
