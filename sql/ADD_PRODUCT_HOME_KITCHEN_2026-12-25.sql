ALTER TABLE public.products ADD COLUMN IF NOT EXISTS home_kitchen boolean;

GRANT SELECT (home_kitchen) ON public.products TO anon, authenticated;
GRANT INSERT (home_kitchen), UPDATE (home_kitchen) ON public.products TO authenticated;
GRANT SELECT (producer_type) ON public.vendors TO anon, authenticated;
GRANT SELECT (payment_mode) ON public.locations TO anon, authenticated;
GRANT UPDATE (payment_mode) ON public.locations TO authenticated;

UPDATE public.locations SET address = '100 Riverside Rd, Kalispell, MT 59901' WHERE id = 1 AND address = '100 Riverside RdKalispell, MT 59901';
UPDATE public.locations SET address = '6575 MT Highway 35, Bigfork, MT 59911' WHERE id = 2 AND address = '6575 MT Highway 35Bigfork,  MT 59911';

NOTIFY pgrst, 'reload schema';
