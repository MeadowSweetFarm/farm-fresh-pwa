-- Farm Fresh Montana — Social media links for producers (vendors) and locations
-- ffm-v122 · 2026-12-24 · Idempotent: safe to run more than once.
--
-- OPTIONAL: until this runs, the Social Media Links forms keep working by saving
-- Facebook / Instagram / TikTok / X links on the user's own device (localStorage).
-- After this runs, those links save to Supabase and show on the public
-- producer-public.html and location.html pages.
-- The Website field reuses the existing "website" column on both tables.

ALTER TABLE public.vendors   ADD COLUMN IF NOT EXISTS facebook_url  text;
ALTER TABLE public.vendors   ADD COLUMN IF NOT EXISTS instagram_url text;
ALTER TABLE public.vendors   ADD COLUMN IF NOT EXISTS tiktok_url    text;
ALTER TABLE public.vendors   ADD COLUMN IF NOT EXISTS x_url         text;

ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS facebook_url  text;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS instagram_url text;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS tiktok_url    text;
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS x_url         text;

COMMENT ON COLUMN public.vendors.facebook_url  IS 'Producer Facebook Page URL (https), shown on the public producer page.';
COMMENT ON COLUMN public.vendors.instagram_url IS 'Producer Instagram profile URL (https).';
COMMENT ON COLUMN public.vendors.tiktok_url    IS 'Producer TikTok profile URL (https).';
COMMENT ON COLUMN public.vendors.x_url         IS 'Producer X (Twitter) profile URL (https).';
COMMENT ON COLUMN public.locations.facebook_url  IS 'Location Facebook Page URL (https), shown on the public location page.';
COMMENT ON COLUMN public.locations.instagram_url IS 'Location Instagram profile URL (https).';
COMMENT ON COLUMN public.locations.tiktok_url    IS 'Location TikTok profile URL (https).';
COMMENT ON COLUMN public.locations.x_url         IS 'Location X (Twitter) profile URL (https).';

-- Refresh the PostgREST schema cache so the new columns are visible immediately.
NOTIFY pgrst, 'reload schema';
