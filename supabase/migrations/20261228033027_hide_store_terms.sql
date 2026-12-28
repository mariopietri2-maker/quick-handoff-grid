-- What a store pays Fresh2GO is not readable from the stores table any more, only from store_terms() (the store itself and admins).
-- A column added to stores later needs its own GRANT SELECT (and a place in STORE_COLUMNS, src/lib/store-terms.ts).
REVOKE SELECT ON public.stores FROM anon, authenticated;
DO $do$
BEGIN
  EXECUTE 'GRANT SELECT (' || (
    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'stores'
       AND column_name NOT IN ('commission_pct', 'ext_commission_pct', 'ext_flat_fee', 'ext_margin_pct', 'card_fee_mode')
  ) || ') ON public.stores TO anon, authenticated';
END $do$;
REVOKE EXECUTE ON FUNCTION public.resolve_commission_pct(uuid, numeric) FROM PUBLIC, anon, authenticated;
