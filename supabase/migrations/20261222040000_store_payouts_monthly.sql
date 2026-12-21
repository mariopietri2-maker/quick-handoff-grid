-- Applied in production on 2026-12-22.
alter table public.platform_settings
  add column if not exists store_payout_schedule text not null default 'monthly' check (store_payout_schedule in ('monthly','interval')),
  add column if not exists store_payout_day integer not null default 1 check (store_payout_day between 1 and 28);
alter table public.stores add column if not exists payout_statement_required boolean not null default true;
-- Los Andreas and Pizza Pan 1+1 are paid without an Epsilon statement first.
update public.stores set payout_statement_required = false
  where id in ('3712ed58-0b5a-45f9-b944-2ba9f4a39a9a','6f1bd04b-5092-41a7-b68f-e3f40d63d904');
-- guard_store_stripe_columns(): only admins/service can change stores.payout_statement_required.
