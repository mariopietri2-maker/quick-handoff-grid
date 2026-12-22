-- Applied in production on 2026-12-22.
alter table public.platform_settings drop constraint if exists platform_settings_store_payout_schedule_check;
alter table public.platform_settings add constraint platform_settings_store_payout_schedule_check
  check (store_payout_schedule in ('monthly','semimonthly','interval'));
update public.platform_settings set store_payout_schedule = 'semimonthly' where id = 1;
