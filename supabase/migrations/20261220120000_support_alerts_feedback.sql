-- Applied to production 2026-12-20 (migration "support_alerts_feedback").
-- 1) Bot replies once per conversation (honest acknowledgement) instead of a canned reply to every message.
-- 2) trg_live_chat_notify: customer live-chat message -> owner alert; staff reply -> push to customer.
-- 3) app_feedback table (rating, kind, message) + RLS + owner alert on insert.
-- See the applied SQL in Supabase migrations history for the full function bodies.
CREATE TABLE IF NOT EXISTS public.app_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('idea','problem','praise','store','other')),
  message text CHECK (char_length(message) <= 2000),
  app text NOT NULL DEFAULT 'customer',
  app_version text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','seen','done')),
  created_at timestamptz NOT NULL DEFAULT now()
);
