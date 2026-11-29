-- Daily summary alert: orders, cash, card, cancelled.

CREATE OR REPLACE FUNCTION public.daily_order_summary_alert()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_cash integer;
  v_card integer;
  v_cancelled integer;
  v_body text;
BEGIN
  SELECT count(*) INTO v_total FROM orders WHERE created_at >= date_trunc('day', now());
  SELECT count(*) INTO v_cash FROM orders WHERE created_at >= date_trunc('day', now()) AND payment_method = 'cash' AND status <> 'cancelled';
  SELECT count(*) INTO v_card FROM orders WHERE created_at >= date_trunc('day', now()) AND payment_method = 'card' AND status <> 'cancelled';
  SELECT count(*) INTO v_cancelled FROM orders WHERE created_at >= date_trunc('day', now()) AND status = 'cancelled';

  v_body := format('Σήμερα: %s παραγγελίες · μετρητά %s · κάρτα %s · ακυρώσεις %s', v_total, v_cash, v_card, v_cancelled);

  PERFORM public.enqueue_alert(
    p_event_type => 'daily_summary',
    p_severity   => 'info',
    p_title      => 'Ημερήσια σύνοψη',
    p_body       => v_body,
    p_data       => jsonb_build_object('total', v_total, 'cash', v_cash, 'card', v_card, 'cancelled', v_cancelled),
    p_dedupe_key => 'daily_summary:' || to_char(now(), 'YYYYMMDD')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.daily_order_summary_alert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.daily_order_summary_alert() TO service_role;

DO $$
BEGIN
  PERFORM cron.unschedule('daily-order-summary-21h');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'daily-order-summary-21h',
  '0 19 * * *',
  $$ SELECT public.daily_order_summary_alert(); $$
);
