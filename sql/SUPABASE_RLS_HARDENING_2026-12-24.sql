-- ============================================================================
-- Farm Fresh Montana — Supabase Auth JWT & Row-Level Security (RLS) Hardening
-- Date: 2026-12-24
-- ============================================================================
-- PREREQUISITES BEFORE RUNNING THIS SCRIPT IN SUPABASE SQL EDITOR:
--   1. Deploy the updated app (netlify/functions/auth-login.js + shared/ffm-auth.js).
--   2. Confirm SUPABASE_SERVICE_KEY is set in Netlify Environment Variables.
--   3. Test logging in once via login.html and verify FFMAuth.isJwtActive() === true.
--
-- SAFE TO RE-RUN: Fully idempotent. Every table block checks to_regclass() first
-- and replaces existing policies cleanly.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. JWT Claim Helper Functions (read tamper-proof app_metadata from auth.jwt())
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ffm_jwt_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'ffm_role', ''));
$$;

CREATE OR REPLACE FUNCTION public.ffm_jwt_vendor_id()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce(auth.jwt() -> 'app_metadata' ->> 'ffm_vendor_id', '') ~ '^[0-9]+$'
    THEN (auth.jwt() -> 'app_metadata' ->> 'ffm_vendor_id')::bigint
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.ffm_jwt_location_id()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce(auth.jwt() -> 'app_metadata' ->> 'ffm_location_id', '') ~ '^[0-9]+$'
    THEN (auth.jwt() -> 'app_metadata' ->> 'ffm_location_id')::bigint
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.ffm_jwt_customer_id()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce(auth.jwt() -> 'app_metadata' ->> 'ffm_customer_id', '') ~ '^[0-9]+$'
    THEN (auth.jwt() -> 'app_metadata' ->> 'ffm_customer_id')::bigint
    ELSE NULL
  END;
$$;

REVOKE ALL ON FUNCTION public.ffm_jwt_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ffm_jwt_vendor_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ffm_jwt_location_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ffm_jwt_customer_id() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.ffm_jwt_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ffm_jwt_vendor_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ffm_jwt_location_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ffm_jwt_customer_id() TO anon, authenticated;

-- Helper procedure to drop all existing policies on a public table before applying strict ones
CREATE OR REPLACE FUNCTION public._ffm_drop_all_policies(p_table text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = p_table
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, p_table);
  END LOOP;
END;
$$;

-- ============================================================================
-- 2. LOCKED-DOWN TABLES (ZERO anon writes — authenticated JWT roles only)
-- ============================================================================

-- 2.1 products (public SELECT; admin all; producer own vendor_id; location stock updates)
DO $$
BEGIN
  IF to_regclass('public.products') IS NOT NULL THEN
    ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('products');

    CREATE POLICY ffm_products_public_select
      ON public.products FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_products_admin_all
      ON public.products FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_products_producer_own
      ON public.products FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());

    CREATE POLICY ffm_products_location_stock_update
      ON public.products FOR UPDATE
      TO authenticated
      USING (public.ffm_jwt_role() = 'location')
      WITH CHECK (public.ffm_jwt_role() = 'location');
  END IF;
END $$;

-- 2.2 vendors (public SELECT for storefront; admin all; producer update own row)
DO $$
BEGIN
  IF to_regclass('public.vendors') IS NOT NULL THEN
    ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('vendors');

    CREATE POLICY ffm_vendors_public_select
      ON public.vendors FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_vendors_admin_all
      ON public.vendors FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_vendors_producer_update_own
      ON public.vendors FOR UPDATE
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND id = public.ffm_jwt_vendor_id());
  END IF;
END $$;

-- 2.3 locations (public SELECT for storefront; admin all; location update own row)
DO $$
BEGIN
  IF to_regclass('public.locations') IS NOT NULL THEN
    ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('locations');

    CREATE POLICY ffm_locations_public_select
      ON public.locations FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_locations_admin_all
      ON public.locations FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_locations_location_update_own
      ON public.locations FOR UPDATE
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND id = public.ffm_jwt_location_id());
  END IF;
END $$;

-- 2.4 categories (public SELECT; admin all)
DO $$
BEGIN
  IF to_regclass('public.categories') IS NOT NULL THEN
    ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('categories');

    CREATE POLICY ffm_categories_public_select
      ON public.categories FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_categories_admin_all
      ON public.categories FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');
  END IF;
END $$;

-- 2.5 settings (admin all; anon SELECT remains limited to non-secret columns granted in SUPABASE_AUTH_RPC)
DO $$
BEGIN
  IF to_regclass('public.settings') IS NOT NULL THEN
    ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('settings');

    CREATE POLICY ffm_settings_public_select
      ON public.settings FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_settings_admin_all
      ON public.settings FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');
  END IF;
END $$;

-- 2.6 sales (ZERO anon access; admin all; location own location_id; producer select sales containing their items)
DO $$
BEGIN
  IF to_regclass('public.sales') IS NOT NULL THEN
    ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('sales');

    CREATE POLICY ffm_sales_admin_all
      ON public.sales FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_sales_location_own
      ON public.sales FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_sales_producer_select
      ON public.sales FOR SELECT
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.sale_items si
           WHERE si.sale_id = sales.id
             AND si.vendor_id = public.ffm_jwt_vendor_id()
        )
      );
  END IF;
END $$;

-- 2.7 sale_items (ZERO anon access; admin all; location insert/select for own location's sales; producer select own vendor_id)
DO $$
BEGIN
  IF to_regclass('public.sale_items') IS NOT NULL THEN
    ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('sale_items');

    CREATE POLICY ffm_sale_items_admin_all
      ON public.sale_items FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_sale_items_location_own
      ON public.sale_items FOR ALL
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'location'
        AND EXISTS (
          SELECT 1 FROM public.sales s
           WHERE s.id = sale_items.sale_id
             AND s.location_id = public.ffm_jwt_location_id()
        )
      )
      WITH CHECK (
        public.ffm_jwt_role() = 'location'
        AND EXISTS (
          SELECT 1 FROM public.sales s
           WHERE s.id = sale_items.sale_id
             AND s.location_id = public.ffm_jwt_location_id()
        )
      );

    CREATE POLICY ffm_sale_items_producer_select_own
      ON public.sale_items FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());
  END IF;
END $$;

-- 2.8 cash_disbursements (ZERO anon access; admin all; location insert/select own location; producer select & verify pickup on own vendor_id)
DO $$
BEGIN
  IF to_regclass('public.cash_disbursements') IS NOT NULL THEN
    ALTER TABLE public.cash_disbursements ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('cash_disbursements');

    CREATE POLICY ffm_disb_admin_all
      ON public.cash_disbursements FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_disb_location_select_own
      ON public.cash_disbursements FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_disb_location_insert_own
      ON public.cash_disbursements FOR INSERT
      TO authenticated
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_disb_producer_select_own
      ON public.cash_disbursements FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());

    CREATE POLICY ffm_disb_producer_verify_own
      ON public.cash_disbursements FOR UPDATE
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());
  END IF;
END $$;

-- 2.9 campaigns, campaign_locations, campaign_products (public SELECT; admin all; producer own vendor_id)
DO $$
BEGIN
  IF to_regclass('public.campaigns') IS NOT NULL THEN
    ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('campaigns');

    CREATE POLICY ffm_campaigns_public_select
      ON public.campaigns FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_campaigns_admin_all
      ON public.campaigns FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_campaigns_producer_own
      ON public.campaigns FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());
  END IF;

  IF to_regclass('public.campaign_locations') IS NOT NULL THEN
    ALTER TABLE public.campaign_locations ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('campaign_locations');

    CREATE POLICY ffm_camp_locs_public_select
      ON public.campaign_locations FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_camp_locs_admin_all
      ON public.campaign_locations FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_camp_locs_producer_own
      ON public.campaign_locations FOR ALL
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.campaigns c
           WHERE c.id = campaign_locations.campaign_id
             AND c.vendor_id = public.ffm_jwt_vendor_id()
        )
      )
      WITH CHECK (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.campaigns c
           WHERE c.id = campaign_locations.campaign_id
             AND c.vendor_id = public.ffm_jwt_vendor_id()
        )
      );
  END IF;

  IF to_regclass('public.campaign_products') IS NOT NULL THEN
    ALTER TABLE public.campaign_products ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('campaign_products');

    CREATE POLICY ffm_camp_prods_public_select
      ON public.campaign_products FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_camp_prods_admin_all
      ON public.campaign_products FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_camp_prods_producer_own
      ON public.campaign_products FOR ALL
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.campaigns c
           WHERE c.id = campaign_products.campaign_id
             AND c.vendor_id = public.ffm_jwt_vendor_id()
        )
      )
      WITH CHECK (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.campaigns c
           WHERE c.id = campaign_products.campaign_id
             AND c.vendor_id = public.ffm_jwt_vendor_id()
        )
      );
  END IF;
END $$;

-- 2.10 marketing_campaigns (public SELECT for promos; admin all; producer own vendor_id; location own location_id)
DO $$
BEGIN
  IF to_regclass('public.marketing_campaigns') IS NOT NULL THEN
    ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('marketing_campaigns');

    CREATE POLICY ffm_mkt_camp_public_select
      ON public.marketing_campaigns FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_mkt_camp_admin_all
      ON public.marketing_campaigns FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_mkt_camp_producer_own
      ON public.marketing_campaigns FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());

    CREATE POLICY ffm_mkt_camp_location_own
      ON public.marketing_campaigns FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());
  END IF;
END $$;

-- 2.11 location_inventory (public SELECT; admin all; location own location_id; producer own products)
DO $$
BEGIN
  IF to_regclass('public.location_inventory') IS NOT NULL THEN
    ALTER TABLE public.location_inventory ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('location_inventory');

    CREATE POLICY ffm_loc_inv_public_select
      ON public.location_inventory FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_loc_inv_admin_all
      ON public.location_inventory FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_loc_inv_location_own
      ON public.location_inventory FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_loc_inv_producer_own
      ON public.location_inventory FOR ALL
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.products p
           WHERE p.id = location_inventory.product_id
             AND p.vendor_id = public.ffm_jwt_vendor_id()
        )
      )
      WITH CHECK (
        public.ffm_jwt_role() = 'producer'
        AND EXISTS (
          SELECT 1 FROM public.products p
           WHERE p.id = location_inventory.product_id
             AND p.vendor_id = public.ffm_jwt_vendor_id()
        )
      );
  END IF;
END $$;

-- 2.12 location_vendors (public SELECT; admin all; location own location_id; producer own vendor_id)
DO $$
BEGIN
  IF to_regclass('public.location_vendors') IS NOT NULL THEN
    ALTER TABLE public.location_vendors ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('location_vendors');

    CREATE POLICY ffm_loc_vendors_public_select
      ON public.location_vendors FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY ffm_loc_vendors_admin_all
      ON public.location_vendors FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_loc_vendors_location_own
      ON public.location_vendors FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_loc_vendors_producer_own
      ON public.location_vendors FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());
  END IF;
END $$;

-- 2.13 producer_documents (ZERO anon access; admin all; producer own vendor_id; location select for its vendors)
DO $$
BEGIN
  IF to_regclass('public.producer_documents') IS NOT NULL THEN
    ALTER TABLE public.producer_documents ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('producer_documents');

    CREATE POLICY ffm_prod_docs_admin_all
      ON public.producer_documents FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_prod_docs_producer_own
      ON public.producer_documents FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());

    CREATE POLICY ffm_prod_docs_location_select
      ON public.producer_documents FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() = 'location');
  END IF;
END $$;

-- 2.14 vendor_location_requests (ZERO anon access; admin all; producer own vendor_id; location own location_id)
DO $$
BEGIN
  IF to_regclass('public.vendor_location_requests') IS NOT NULL THEN
    ALTER TABLE public.vendor_location_requests ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('vendor_location_requests');

    CREATE POLICY ffm_vlr_admin_all
      ON public.vendor_location_requests FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_vlr_producer_own
      ON public.vendor_location_requests FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());

    CREATE POLICY ffm_vlr_location_own
      ON public.vendor_location_requests FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());
  END IF;
END $$;

-- 2.15 audit_log (ZERO anon access; authenticated INSERT; admin SELECT/ALL)
DO $$
BEGIN
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('audit_log');

    CREATE POLICY ffm_audit_admin_all
      ON public.audit_log FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_audit_auth_insert
      ON public.audit_log FOR INSERT
      TO authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- 3. PUBLIC STOREFRONT & GUEST CHECKOUT TABLES (Carefully Scoped anon Access)
-- ============================================================================
-- NOTE: The tables below support public customer self-signup and guest pre-delivery
-- checkout (signup.html, predelivery.html, promo.html, order.html, pay.html, confirm.html).
-- anon is granted ONLY the minimum operations required so guest checkout never breaks.

-- 3.1 customers (anon INSERT for self-registration only; admin all; customer own row; location/producer read for POS/marketing)
DO $$
BEGIN
  IF to_regclass('public.customers') IS NOT NULL THEN
    ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('customers');

    CREATE POLICY ffm_customers_anon_signup
      ON public.customers FOR INSERT
      TO anon
      WITH CHECK (true);

    CREATE POLICY ffm_customers_admin_all
      ON public.customers FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_customers_self_own
      ON public.customers FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'customer' AND id = public.ffm_jwt_customer_id())
      WITH CHECK (public.ffm_jwt_role() = 'customer' AND id = public.ffm_jwt_customer_id());

    CREATE POLICY ffm_customers_staff_select
      ON public.customers FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() IN ('location', 'producer'));

    CREATE POLICY ffm_customers_producer_import
      ON public.customers FOR INSERT
      TO authenticated
      WITH CHECK (public.ffm_jwt_role() = 'producer');
  END IF;
END $$;

-- 3.2 customer_connections (admin all; customer own; producer own; anon invite token lookup)
DO $$
BEGIN
  IF to_regclass('public.customer_connections') IS NOT NULL THEN
    ALTER TABLE public.customer_connections ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('customer_connections');

    CREATE POLICY ffm_cc_admin_all
      ON public.customer_connections FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_cc_customer_own
      ON public.customer_connections FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'customer' AND customer_id = public.ffm_jwt_customer_id())
      WITH CHECK (public.ffm_jwt_role() = 'customer' AND customer_id = public.ffm_jwt_customer_id());

    CREATE POLICY ffm_cc_producer_own
      ON public.customer_connections FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND producer_id = public.ffm_jwt_vendor_id())
      WITH CHECK (public.ffm_jwt_role() = 'producer' AND producer_id = public.ffm_jwt_vendor_id());

    -- Public invite acceptance flow on login.html?invite=...
    CREATE POLICY ffm_cc_anon_invite_select
      ON public.customer_connections FOR SELECT
      TO anon
      USING (invite_token IS NOT NULL);
  END IF;
END $$;

-- 3.3 orders & order_items (authenticated customer/staff; admin all)
DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('orders');

    CREATE POLICY ffm_orders_admin_all
      ON public.orders FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_orders_customer_own
      ON public.orders FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'customer' AND customer_id = public.ffm_jwt_customer_id())
      WITH CHECK (public.ffm_jwt_role() = 'customer' AND customer_id = public.ffm_jwt_customer_id());

    CREATE POLICY ffm_orders_staff_select
      ON public.orders FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() IN ('location', 'producer'));
  END IF;

  IF to_regclass('public.order_items') IS NOT NULL THEN
    ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('order_items');

    CREATE POLICY ffm_order_items_admin_all
      ON public.order_items FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_order_items_customer_own
      ON public.order_items FOR ALL
      TO authenticated
      USING (
        public.ffm_jwt_role() = 'customer'
        AND EXISTS (
          SELECT 1 FROM public.orders o
           WHERE o.id = order_items.order_id
             AND o.customer_id = public.ffm_jwt_customer_id()
        )
      )
      WITH CHECK (
        public.ffm_jwt_role() = 'customer'
        AND EXISTS (
          SELECT 1 FROM public.orders o
           WHERE o.id = order_items.order_id
             AND o.customer_id = public.ffm_jwt_customer_id()
        )
      );

    CREATE POLICY ffm_order_items_producer_select
      ON public.order_items FOR SELECT
      TO authenticated
      USING (public.ffm_jwt_role() = 'producer' AND vendor_id = public.ffm_jwt_vendor_id());
  END IF;
END $$;

-- 3.4 predelivery_orders & predelivery_order_items
-- NOTE: Guest checkout (predelivery.html, promo.html, order.html, pay.html, confirm.html)
-- uses anon INSERT/SELECT/UPDATE by order_number. DELETE is blocked for anon.
DO $$
BEGIN
  IF to_regclass('public.predelivery_orders') IS NOT NULL THEN
    ALTER TABLE public.predelivery_orders ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('predelivery_orders');

    CREATE POLICY ffm_pre_orders_admin_all
      ON public.predelivery_orders FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_pre_orders_staff_all
      ON public.predelivery_orders FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() IN ('location', 'producer'))
      WITH CHECK (public.ffm_jwt_role() IN ('location', 'producer'));

    CREATE POLICY ffm_pre_orders_customer_all
      ON public.predelivery_orders FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'customer')
      WITH CHECK (public.ffm_jwt_role() = 'customer');

    CREATE POLICY ffm_pre_orders_anon_guest_insert
      ON public.predelivery_orders FOR INSERT
      TO anon
      WITH CHECK (true);

    CREATE POLICY ffm_pre_orders_anon_guest_select
      ON public.predelivery_orders FOR SELECT
      TO anon
      USING (true);

    CREATE POLICY ffm_pre_orders_anon_guest_update
      ON public.predelivery_orders FOR UPDATE
      TO anon
      USING (true)
      WITH CHECK (true);
  END IF;

  IF to_regclass('public.predelivery_order_items') IS NOT NULL THEN
    ALTER TABLE public.predelivery_order_items ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('predelivery_order_items');

    CREATE POLICY ffm_pre_items_admin_all
      ON public.predelivery_order_items FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_pre_items_auth_all
      ON public.predelivery_order_items FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() IN ('location', 'producer', 'customer'))
      WITH CHECK (public.ffm_jwt_role() IN ('location', 'producer', 'customer'));

    CREATE POLICY ffm_pre_items_anon_guest_insert
      ON public.predelivery_order_items FOR INSERT
      TO anon
      WITH CHECK (true);

    CREATE POLICY ffm_pre_items_anon_guest_select
      ON public.predelivery_order_items FOR SELECT
      TO anon
      USING (true);
  END IF;
END $$;

-- 3.5 market_registration_log (admin all; location insert/select; anon insert from confirm.html guest confirmation)
DO $$
BEGIN
  IF to_regclass('public.market_registration_log') IS NOT NULL THEN
    ALTER TABLE public.market_registration_log ENABLE ROW LEVEL SECURITY;
    PERFORM public._ffm_drop_all_policies('market_registration_log');

    CREATE POLICY ffm_mrl_admin_all
      ON public.market_registration_log FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'admin')
      WITH CHECK (public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_mrl_location_own
      ON public.market_registration_log FOR ALL
      TO authenticated
      USING (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id())
      WITH CHECK (public.ffm_jwt_role() = 'location' AND location_id = public.ffm_jwt_location_id());

    CREATE POLICY ffm_mrl_anon_confirm_insert
      ON public.market_registration_log FOR INSERT
      TO anon
      WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- 4. SUPABASE STORAGE (system-files bucket: public SELECT, admin-only writes)
-- ============================================================================
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS ffm_system_files_public_select ON storage.objects;
    DROP POLICY IF EXISTS ffm_system_files_admin_insert ON storage.objects;
    DROP POLICY IF EXISTS ffm_system_files_admin_update ON storage.objects;
    DROP POLICY IF EXISTS ffm_system_files_admin_delete ON storage.objects;

    CREATE POLICY ffm_system_files_public_select
      ON storage.objects FOR SELECT
      TO anon, authenticated
      USING (bucket_id = 'system-files');

    CREATE POLICY ffm_system_files_admin_insert
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'system-files' AND public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_system_files_admin_update
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'system-files' AND public.ffm_jwt_role() = 'admin')
      WITH CHECK (bucket_id = 'system-files' AND public.ffm_jwt_role() = 'admin');

    CREATE POLICY ffm_system_files_admin_delete
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'system-files' AND public.ffm_jwt_role() = 'admin');
  END IF;
END $$;

-- Clean up helper function
DROP FUNCTION IF EXISTS public._ffm_drop_all_policies(text);
