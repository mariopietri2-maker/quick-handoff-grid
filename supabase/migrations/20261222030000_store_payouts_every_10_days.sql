-- Applied in production on 2026-12-22.
alter table public.platform_settings
  add column if not exists store_payout_interval_days integer not null default 10
  check (store_payout_interval_days between 1 and 60);
-- The store-payouts cron now runs daily at 09:13 UTC; the edge function only pays a store
-- when its last non-failed payout is at least store_payout_interval_days old.
select cron.alter_job((select jobid from cron.job where jobname = 'store-payouts-weekly'), schedule => '13 9 * * *');
