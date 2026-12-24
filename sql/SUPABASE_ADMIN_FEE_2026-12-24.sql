-- Farm Fresh Montana - 0.25% Admin Fee on sales (card and cash)
-- Date: 2026-12-24
-- Idempotent migration: safe to re-run in the Supabase SQL Editor.
-- No credentials or secrets.
--
-- Purpose: every sale (card or cash) carries a 0.25% admin fee, paid by producers and
-- locations in proportion to their cut of the sale before transaction fees. The fee is
-- stored on each sale (sales.admin_fee) and on each producer disbursement
-- (cash_disbursements.admin_fee = total, split into admin_fee_producer / admin_fee_location).
--
-- Until this migration is run, checkout detects the missing column(s) and retries the
-- insert without them, so live checkout keeps working.

ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS admin_fee numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.cash_disbursements ADD COLUMN IF NOT EXISTS admin_fee numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.cash_disbursements ADD COLUMN IF NOT EXISTS admin_fee_producer numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.cash_disbursements ADD COLUMN IF NOT EXISTS admin_fee_location numeric(10,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.sales.admin_fee IS
  'Total 0.25% admin fee for this sale (sum of admin_fee across its cash_disbursements rows), credited to the admin account.';
COMMENT ON COLUMN public.cash_disbursements.admin_fee IS
  'Total 0.25% admin fee on this producer''s share of the sale (admin_fee_producer + admin_fee_location).';
COMMENT ON COLUMN public.cash_disbursements.admin_fee_producer IS
  'Producer''s share of the 0.25% admin fee (deducted from net_amount), proportional to the producer''s cut before transaction fees.';
COMMENT ON COLUMN public.cash_disbursements.admin_fee_location IS
  'Location''s share of the 0.25% admin fee, proportional to the location fee before transaction fees.';
