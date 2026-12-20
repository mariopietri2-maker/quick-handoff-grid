-- Applied to production 2026-12-20 (migration pickup_store_can_complete).
-- enforce_order_lifecycle: a store can mark a pickup order (fulfilment = 'pickup') as collected: ready -> delivered.
SELECT 1;
