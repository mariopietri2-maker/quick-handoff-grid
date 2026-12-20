-- Applied to production 2026-12-20 (migration store_card_fee_stripe_actual).
-- stores.card_fee_mode: 'flat' (platform_settings.store_card_fee, €0.25) or 'stripe_actual'.
-- Los Andreas + Pizza Pan (0% commission) = 'stripe_actual': the store pays exactly Stripe's fee on each card order.
-- orders.stripe_fee is filled by the sync-stripe-fees edge function (cron sync-stripe-fees-15m).
-- charge_store_card_fee(order, store, fee) / record_stripe_fee(order, fee); delivery trigger calls charge_store_card_fee.
-- One-off: order 86e9d43e card_fee changed from -0.25 to -0.89 (Pizza Pan balance 22.11).
SELECT 1;
