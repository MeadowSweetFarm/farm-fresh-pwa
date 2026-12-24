-- Farm Fresh Montana — Quick Launch admin approval ("active" flag)
-- Date: 2026-12-24
-- Idempotent: safe to re-run in the Supabase SQL Editor.
--
-- Adds an "active" flag to producers (vendors) and locations.
-- Existing producers and locations default to active = true (stay live).
-- Quick Launch signups are created with active = false (pending admin approval)
-- and are hidden from public/anon reads until an admin clicks "Approve & Go Live".

ALTER TABLE public.vendors   ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.vendors.active IS
  'false = Quick Launch signup pending admin approval (hidden from public storefront). true = live.';
COMMENT ON COLUMN public.locations.active IS
  'false = Quick Launch signup pending admin approval (hidden from public storefront). true = live.';

-- Public (anon) storefront reads only see live rows.
-- Signed-in admin / producer / location sessions keep full read access so pending
-- accounts can finish setup and admins can review them.
DROP POLICY IF EXISTS ffm_vendors_public_select ON public.vendors;
CREATE POLICY ffm_vendors_public_select
  ON public.vendors FOR SELECT
  TO anon, authenticated
  USING (
    active = true
    OR public.ffm_jwt_role() IN ('admin', 'location')
    OR (public.ffm_jwt_role() = 'producer' AND id = public.ffm_jwt_vendor_id())
  );

DROP POLICY IF EXISTS ffm_locations_public_select ON public.locations;
CREATE POLICY ffm_locations_public_select
  ON public.locations FOR SELECT
  TO anon, authenticated
  USING (
    active = true
    OR public.ffm_jwt_role() IN ('admin', 'producer')
    OR (public.ffm_jwt_role() = 'location' AND id = public.ffm_jwt_location_id())
  );

-- Products of a pending producer stay hidden from public reads too.
-- (The producer still sees their own products via ffm_products_producer_own.)
DROP POLICY IF EXISTS ffm_products_public_select ON public.products;
CREATE POLICY ffm_products_public_select
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (
    public.ffm_jwt_role() IN ('admin', 'location')
    OR (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
    OR NOT EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = products.vendor_id AND v.active = false
    )
  );
