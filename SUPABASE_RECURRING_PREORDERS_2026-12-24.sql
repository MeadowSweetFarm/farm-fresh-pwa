-- Farm Fresh Montana — Weekly / Bi-Weekly Recurring Pre-Orders
-- Date: 2026-12-24
-- Idempotent migration: safe to re-run in the Supabase SQL Editor.
--
-- TABLE NOTE: Customer Pre-Delivery (pre-order) orders are stored in public.predelivery_orders
-- (used by predelivery.html, customer.html, order.html, promo.html, producer.html, home.html,
-- confirm.html and pay.html). public.orders holds walk-up / cart purchase history, so the
-- recurrence columns are added to public.predelivery_orders.
--
-- TYPE NOTE: predelivery_orders.id is bigint (numeric ids such as 7, 8, 9), not uuid,
-- so parent_order_id is bigint to match 100%.
--
-- SAFETY: A recurring cycle never charges a card. When the producer taps Picked Up on an
-- active recurring order, the app queues the next cycle as a new 'pending' pre-delivery order
-- (+7 days weekly, +14 days every 2 weeks). The producer confirms stock/date and the customer
-- gets the normal confirm & pay link.

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS recurrence_frequency text NOT NULL DEFAULT 'none';

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS recurrence_active boolean NOT NULL DEFAULT false;

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS parent_order_id bigint;

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS next_order_created boolean NOT NULL DEFAULT false;

-- Only 'none', 'weekly', 'biweekly' are allowed.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'predelivery_orders_recurrence_frequency_check'
       AND conrelid = 'public.predelivery_orders'::regclass
  ) THEN
    ALTER TABLE public.predelivery_orders
      ADD CONSTRAINT predelivery_orders_recurrence_frequency_check
      CHECK (recurrence_frequency IN ('none', 'weekly', 'biweekly'));
  END IF;
END $$;

-- Link each queued cycle back to the order it came from (kept if the parent is ever removed).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'predelivery_orders_parent_order_id_fkey'
       AND conrelid = 'public.predelivery_orders'::regclass
  ) THEN
    ALTER TABLE public.predelivery_orders
      ADD CONSTRAINT predelivery_orders_parent_order_id_fkey
      FOREIGN KEY (parent_order_id) REFERENCES public.predelivery_orders(id) ON DELETE SET NULL;
  END IF;
END $$;

-- One queued next cycle per parent order, so a double tap can never create duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS uq_predelivery_orders_parent_order
  ON public.predelivery_orders (parent_order_id)
  WHERE parent_order_id IS NOT NULL;

COMMENT ON COLUMN public.predelivery_orders.recurrence_frequency IS
  'Standing pre-order frequency: none, weekly (+7 days) or biweekly (+14 days).';
COMMENT ON COLUMN public.predelivery_orders.recurrence_active IS
  'True while the standing pre-order repeats. Stop Repeating sets false; Resume Repeating sets true.';
COMMENT ON COLUMN public.predelivery_orders.parent_order_id IS
  'Previous cycle predelivery_orders.id that queued this order.';
COMMENT ON COLUMN public.predelivery_orders.next_order_created IS
  'True once the next recurring cycle has been queued from this order (prevents duplicates).';

-- GRANTS: the RLS hardening only restricted anon to column-level SELECT on public.vendors and
-- public.locations. public.predelivery_orders keeps table-level grants, which automatically
-- cover new columns, so no extra GRANT is required. These column grants are harmless if
-- table-level grants exist and keep the new columns usable if column-level grants are added later.
GRANT SELECT (recurrence_frequency, recurrence_active, parent_order_id, next_order_created)
  ON public.predelivery_orders TO anon, authenticated;
GRANT INSERT (recurrence_frequency, recurrence_active, parent_order_id, next_order_created)
  ON public.predelivery_orders TO anon, authenticated;
GRANT UPDATE (recurrence_frequency, recurrence_active, parent_order_id, next_order_created)
  ON public.predelivery_orders TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
