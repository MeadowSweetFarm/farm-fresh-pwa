-- Farm Fresh Montana - Stripe Checkout Session ID on sales (database-level duplicate protection)
-- Date: 2026-12-24
-- Idempotent migration: safe to re-run in the Supabase SQL Editor.
-- No credentials or secrets.
--
-- Purpose: location-checkout.html records a card sale after /.netlify/functions/verify-checkout
-- confirms the Stripe Checkout Session is paid. Storing the Stripe session ID on the sale and
-- enforcing uniqueness means the same Stripe payment can never create two sales rows, even
-- across browsers/devices or after local storage is cleared.
--
-- Until this migration is run, location-checkout.html detects the missing column and falls
-- back to its per-browser localStorage duplicate check, so card checkout keeps working.

ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS stripe_session_id text;

CREATE UNIQUE INDEX IF NOT EXISTS sales_stripe_session_id_unique
  ON public.sales (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

COMMENT ON COLUMN public.sales.stripe_session_id IS
  'Stripe Checkout Session ID (cs_...) for card sales recorded by Location Checkout; unique when present.';

-- Notes:
-- * Cash sales leave stripe_session_id NULL and are not affected by the partial unique index.
-- * predelivery_orders is not given a session column: pre-delivery card payments (pay.html ->
--   confirm.html) verify the session server-side and only PATCH the existing order row to
--   'ready for delivery' when it is not already paid, so a replay cannot create a second order.
