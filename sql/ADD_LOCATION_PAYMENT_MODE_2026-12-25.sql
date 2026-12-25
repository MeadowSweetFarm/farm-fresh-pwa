ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS payment_mode text NOT NULL DEFAULT 'both';

UPDATE public.locations SET payment_mode = 'both' WHERE payment_mode IS NULL OR payment_mode NOT IN ('both', 'card_only', 'cash_only');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'locations_payment_mode_check' AND conrelid = 'public.locations'::regclass) THEN
    ALTER TABLE public.locations DROP CONSTRAINT locations_payment_mode_check;
  END IF;
  ALTER TABLE public.locations ADD CONSTRAINT locations_payment_mode_check CHECK (payment_mode IN ('both', 'card_only', 'cash_only'));
END $$;

NOTIFY pgrst, 'reload schema';
