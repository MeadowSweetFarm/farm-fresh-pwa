BEGIN;

UPDATE public.locations
SET active = false
WHERE id = 3 AND name = 'Test Location SQL';

DROP POLICY IF EXISTS ffm_cc_anon_invite_select ON public.customer_connections;
DROP POLICY IF EXISTS ffm_pre_orders_anon_guest_select ON public.predelivery_orders;
DROP POLICY IF EXISTS ffm_pre_orders_anon_guest_update ON public.predelivery_orders;

GRANT ALL ON TABLE public.locations TO service_role;
GRANT ALL ON TABLE public.customer_connections TO service_role;
GRANT ALL ON TABLE public.predelivery_orders TO service_role;
GRANT ALL ON TABLE public.predelivery_order_items TO service_role;

COMMIT;
