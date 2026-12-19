-- Applied in production (patch via pg_get_functiondef + replace):
-- compute_order_split: when the order used a platform-wide promo code
--   (promo_codes.store_id IS NULL), the store's share is computed on the food total
--   BEFORE the discount; Fresh2GO's share (admin_amount / platform_profit) is reduced
--   by the discount. New key: platform_discount.
-- credit_store_wallet_on_delivery: for store-delivered cash orders, if the store's
--   share is larger than the cash it collected, the difference is credited to the
--   store wallet ("Έκπτωση κωδικού (την πληρώνει η Fresh2GO)").
SELECT 1;
