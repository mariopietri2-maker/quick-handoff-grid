-- ntfy / alert_outbox: only notify admin for
--   1) customer support requests (+ customer follow-up messages)
--   2) new customer orders
--   3) real problems (stuck orders, payment errors, etc.)

-- ─── 1) New order (cash placed OR card becomes placed after pay) ─────────────
CREATE OR REPLACE FUNCTION public.trg_alert_new_customer_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store text;
  v_total text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'placed' AND NEW.status IS DISTINCT FROM 'pending' THEN
      RETURN NEW;
    END IF;
    -- pending card: wait until paid → placed (UPDATE path)
    IF NEW.status = 'pending' AND COALESCE(NEW.payment_method, '') IN ('card', 'viva') THEN
      RETURN NEW;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NOT (OLD.status IS DISTINCT FROM 'placed' AND NEW.status = 'placed') THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT COALESCE(s.name, 'κατάστημα') INTO v_store
    FROM public.stores s WHERE s.id = NEW.store_id;
  v_total := COALESCE(NEW.total_amount::text, '?');

  PERFORM public.enqueue_alert(
    p_event_type => 'new_order',
    p_severity   => 'info',
    p_title      => 'Νέα παραγγελία #' || COALESCE(NEW.store_order_number::text, substring(NEW.id::text, 1, 8)),
    p_body       => COALESCE(v_store, 'κατάστημα') || ' · €' || v_total
                   || ' · ' || COALESCE(NEW.payment_method, '?'),
    p_data       => jsonb_build_object(
      'order_id', NEW.id,
      'store_id', NEW.store_id,
      'status', NEW.status,
      'payment_method', NEW.payment_method
    ),
    p_dedupe_key => 'new_order:' || NEW.id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alert_new_customer_order ON public.orders;
CREATE TRIGGER trg_alert_new_customer_order
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_alert_new_customer_order();

-- ─── 2) Customer support ticket opened ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_alert_support_ticket()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.requester_role, '') NOT IN ('customer', 'store') THEN
    RETURN NEW;
  END IF;

  PERFORM public.enqueue_alert(
    p_event_type => 'support_ticket',
    p_severity   => CASE WHEN COALESCE(NEW.priority, '') IN ('sos', 'urgent', 'high') THEN 'critical' ELSE 'warn' END,
    p_title      => 'Υποστήριξη πελάτη',
    p_body       => COALESCE(NEW.category, 'αίτημα') || ': ' || left(COALESCE(NEW.description, '—'), 180),
    p_data       => jsonb_build_object(
      'ticket_id', NEW.id,
      'requester_id', NEW.requester_id,
      'order_id', NEW.order_id,
      'category', NEW.category
    ),
    p_dedupe_key => 'support_ticket:' || NEW.id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alert_support_ticket ON public.support_tickets;
CREATE TRIGGER trg_alert_support_ticket
  AFTER INSERT ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_alert_support_ticket();

-- ─── 3) Customer follow-up message on a ticket ───────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_alert_support_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.sender_role, '') NOT IN ('customer', 'store') THEN
    RETURN NEW;
  END IF;

  PERFORM public.enqueue_alert(
    p_event_type => 'support_message',
    p_severity   => 'warn',
    p_title      => 'Μήνυμα υποστήριξης',
    p_body       => left(COALESCE(NEW.message, '—'), 200),
    p_data       => jsonb_build_object(
      'ticket_id', NEW.ticket_id,
      'sender_id', NEW.sender_id,
      'sender_role', NEW.sender_role
    ),
    p_dedupe_key => 'support_message:' || NEW.id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alert_support_message ON public.ticket_messages;
CREATE TRIGGER trg_alert_support_message
  AFTER INSERT ON public.ticket_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_alert_support_message();
