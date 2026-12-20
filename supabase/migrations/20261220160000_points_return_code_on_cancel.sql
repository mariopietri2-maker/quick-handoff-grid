-- Applied to production 2026-12-20 (migration points_v2_return_code_on_cancel).
-- return_personal_code_on_cancel + trg_return_personal_code_on_cancel (AFTER UPDATE OF status ON orders):
-- when an order becomes 'cancelled', the customer's own personal codes used on it (orders.promo_code)
-- get one use back, so a points code can be used again.
SELECT 1;
