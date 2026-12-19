-- Applied in production via a patch of place_order (see PR):
-- Pizza Pan regular pizzas get an optional group "Δώρο αναψυκτικό 330ml (με 30cm)"
-- (all 330ml soft drinks, price 0). place_order now rejects:
--   * a gift drink without the 30cm size, or more than one gift per pizza
--   * a discount code together with a gift drink or with any offer item ('!' category)
-- Data (modifier rows) was inserted directly; the function patch inserts the checks
-- just before the "Offers don't stack" block.
SELECT 1;
