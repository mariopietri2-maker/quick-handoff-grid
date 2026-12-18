-- order_ship_gate is a read-only health check (ok / stores_open / reasons) that the
-- Play AAB workflow calls with the anon key before building. It was included in
-- 20261218180000_lock_internal_functions; restore anon/authenticated EXECUTE.
GRANT EXECUTE ON FUNCTION public.order_ship_gate() TO anon, authenticated;
