-- Image specs/bytes for Fresh2GO Instagram posts, served by the public social-image edge function.
create table if not exists public.social_media_assets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  mime text not null default 'image/jpeg' check (mime in ('image/jpeg','image/png')),
  data_b64 text,
  spec jsonb,
  note text,
  constraint social_media_assets_has_content check (data_b64 is not null or spec is not null)
);
alter table public.social_media_assets enable row level security;
revoke all on public.social_media_assets from anon, authenticated;
