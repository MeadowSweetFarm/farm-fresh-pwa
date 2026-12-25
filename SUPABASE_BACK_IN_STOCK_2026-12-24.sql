-- Farm Fresh Montana — "Back in Stock" Shopper Alerts
-- Date: 2026-12-24
-- Idempotent migration: safe to re-run in the Supabase SQL Editor.
--
-- NOTE ON TYPES: public.products.id and public.vendors.id are bigint (numeric ids such as 1, 2, 5),
-- not uuid, so product_id and vendor_id below are bigint to match 100%.
-- The row id itself stays uuid.

CREATE TABLE IF NOT EXISTS public.stock_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id bigint NOT NULL,
  vendor_id bigint,
  product_name text,
  customer_name text,
  customer_email text,
  customer_phone text,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_alerts_product_open
  ON public.stock_alerts (product_id)
  WHERE notified_at IS NULL;

-- Managed server-side via SUPABASE_SERVICE_KEY (netlify/functions/stock-alerts.js).
-- No public anon reads of customer contact info.
ALTER TABLE public.stock_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stock_alerts FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
