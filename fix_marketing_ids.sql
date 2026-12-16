-- Fix marketing_campaigns to use integer IDs instead of UUID
ALTER TABLE marketing_campaigns 
  ALTER COLUMN location_ids TYPE integer[] USING location_ids::text[]::integer[],
  ALTER COLUMN product_ids TYPE integer[] USING product_ids::text[]::integer[];
