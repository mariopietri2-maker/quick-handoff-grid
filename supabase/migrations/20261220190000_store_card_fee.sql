-- Applied to production 2026-12-20 (migration store_card_fee).
-- platform_settings.store_card_fee (default 0.25): on every delivered card order the store wallet gets a
-- 'card_fee' line of -0.25 ("Χρέωση κάρτας"), counted as a charge in weekly statements.
-- One-off: order 86e9d43e (19 Dec, Pizza Pan) charged -0.25 manually.
SELECT 1;
