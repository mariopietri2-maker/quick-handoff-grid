-- Applied in production:
-- 1) admin_refund_order: refund goes back to where the customer paid.
--    Card (has a Stripe payment) → 'original_payment' (Stripe refund, process-refunds is poked).
--    Otherwise → 'cash_manual' (recorded only; the store returns the cash).
--    No more in-app wallet credit (the customer apps cannot spend it).
-- 2) Admins can manage all promo codes (new admin screen "Κωδικοί έκπτωσης").
DROP POLICY IF EXISTS "Admins manage promo codes" ON public.promo_codes;
CREATE POLICY "Admins manage promo codes" ON public.promo_codes FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
