-- Epsilon Digital: provider config + per-order invoices (scaffold that was never applied)
-- and a payout statement issued before every store payout.
CREATE TABLE IF NOT EXISTS public.invoice_provider_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  provider text NOT NULL DEFAULT 'none',
  enabled boolean NOT NULL DEFAULT false,
  environment text NOT NULL DEFAULT 'sandbox',
  api_base_url text DEFAULT 'https://beta-api.epsilonnet.gr',
  company_id text,
  branch_id text,
  document_series text,
  default_payment_method text DEFAULT 'cash',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.invoice_provider_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.invoice_provider_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read invoice provider config" ON public.invoice_provider_config;
CREATE POLICY "Admins read invoice provider config" ON public.invoice_provider_config
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins update invoice provider config" ON public.invoice_provider_config;
CREATE POLICY "Admins update invoice provider config" ON public.invoice_provider_config
  FOR UPDATE USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.order_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  issuer_role text NOT NULL CHECK (issuer_role IN ('platform', 'store', 'driver')),
  provider text NOT NULL DEFAULT 'none',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'failed', 'cancelled')),
  number text, fiscal_mark text, fiscal_uid text, fiscal_qr text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, issuer_role)
);
ALTER TABLE public.order_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage order invoices" ON public.order_invoices;
CREATE POLICY "Admins manage order invoices" ON public.order_invoices FOR ALL
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- One statement per store per payout week. Issued through Epsilon BEFORE the money moves.
CREATE TABLE IF NOT EXISTS public.store_payout_statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
  period_key text NOT NULL,
  period_from timestamptz,
  period_to timestamptz NOT NULL DEFAULT now(),
  amount numeric NOT NULL,
  totals jsonb NOT NULL DEFAULT '{}'::jsonb,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'failed')),
  provider text NOT NULL DEFAULT 'epsilon',
  number text, fiscal_mark text, fiscal_uid text, fiscal_qr text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  payout_id uuid REFERENCES public.store_payouts (id) ON DELETE SET NULL,
  issued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, period_key)
);
CREATE INDEX IF NOT EXISTS store_payout_statements_store_idx ON public.store_payout_statements (store_id, created_at DESC);
ALTER TABLE public.store_payout_statements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage payout statements" ON public.store_payout_statements;
CREATE POLICY "Admins manage payout statements" ON public.store_payout_statements FOR ALL
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Store owners read their payout statements" ON public.store_payout_statements;
CREATE POLICY "Store owners read their payout statements" ON public.store_payout_statements FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.owner_id = auth.uid()));

-- Admin switch: require the Epsilon statement before paying (default on).
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS store_payout_statement_required boolean NOT NULL DEFAULT true;
