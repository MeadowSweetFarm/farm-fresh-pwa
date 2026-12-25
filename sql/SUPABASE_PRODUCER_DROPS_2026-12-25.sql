CREATE TABLE IF NOT EXISTS public.producer_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id bigint NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  customer_name text,
  customer_email text,
  customer_phone text,
  source text NOT NULL DEFAULT 'storefront',
  subscribed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_producer_subscribers_vendor
  ON public.producer_subscribers (vendor_id)
  WHERE subscribed = true;

ALTER TABLE public.producer_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.producer_subscribers FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.producer_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id bigint NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  title text NOT NULL,
  subtitle text,
  status text NOT NULL DEFAULT 'open',
  orders_open_at timestamptz,
  orders_close_at timestamptz,
  pickup_windows jsonb NOT NULL DEFAULT '[]'::jsonb,
  launch_notified_at timestamptz,
  reminder_sent_at timestamptz,
  duplicated_from_id uuid REFERENCES public.producer_drops(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'producer_drops_status_check'
       AND conrelid = 'public.producer_drops'::regclass
  ) THEN
    ALTER TABLE public.producer_drops
      ADD CONSTRAINT producer_drops_status_check
      CHECK (status IN ('draft', 'scheduled', 'open', 'closed', 'completed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_producer_drops_vendor_status
  ON public.producer_drops (vendor_id, status, created_at DESC);

ALTER TABLE public.producer_drops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.producer_drops FROM anon, authenticated;
GRANT SELECT ON public.producer_drops TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'producer_drops' AND policyname = 'producer_drops_public_read'
  ) THEN
    CREATE POLICY producer_drops_public_read ON public.producer_drops
      FOR SELECT TO anon, authenticated USING (status IN ('scheduled', 'open', 'closed'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.producer_drop_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drop_id uuid NOT NULL REFERENCES public.producer_drops(id) ON DELETE CASCADE,
  product_id bigint REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  unit_price numeric(10,2) NOT NULL DEFAULT 0,
  batch_qty integer NOT NULL DEFAULT 0,
  ordered_qty integer NOT NULL DEFAULT 0,
  prepped_qty integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_producer_drop_items_drop
  ON public.producer_drop_items (drop_id, sort_order);

ALTER TABLE public.producer_drop_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.producer_drop_items FROM anon, authenticated;
GRANT SELECT ON public.producer_drop_items TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'producer_drop_items' AND policyname = 'producer_drop_items_public_read'
  ) THEN
    CREATE POLICY producer_drop_items_public_read ON public.producer_drop_items
      FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS drop_id uuid REFERENCES public.producer_drops(id) ON DELETE SET NULL;

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS pickup_window_label text;

ALTER TABLE public.predelivery_orders
  ADD COLUMN IF NOT EXISTS drop_items_json jsonb;

CREATE INDEX IF NOT EXISTS idx_predelivery_orders_drop_id
  ON public.predelivery_orders (drop_id)
  WHERE drop_id IS NOT NULL;

GRANT SELECT (drop_id, pickup_window_label, drop_items_json)
  ON public.predelivery_orders TO anon, authenticated;
GRANT INSERT (drop_id, pickup_window_label, drop_items_json)
  ON public.predelivery_orders TO anon, authenticated;
GRANT UPDATE (drop_id, pickup_window_label, drop_items_json)
  ON public.predelivery_orders TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.verify_ffm_login(text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
