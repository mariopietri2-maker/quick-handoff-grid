-- Applied to production 2026-12-20 (migration points_v2).
-- loyalty_settings: redeem_block_points=100, redeem_block_euro=3, redeem_min_order=10.
-- award_loyalty_points: 1 point per € paid (total_amount minus refunds), no streaks/tiers, once per order.
-- clawback_loyalty_on_refund: refunds remove the matching points.
-- redeem_points_coupon(): 100 points -> personal fixed €3 code PONTOI-XXXXXX, min order €10, 90 days, one unused at a time.
-- Old redeem paths (redeem_loyalty_coupon, redeem_loyalty_points) removed/disabled.
-- _apply_stacked_promos: only one code per order (points codes never stack with WELCOME).
-- promo_codes select policy: personal codes visible only to their owner.
-- Full SQL is in the Supabase migration history.
SELECT 1;
