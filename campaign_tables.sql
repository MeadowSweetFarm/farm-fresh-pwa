-- Campaign tables
CREATE TABLE IF NOT EXISTS campaigns (
  id SERIAL PRIMARY KEY,
  vendor_id INTEGER REFERENCES vendors(id),
  name TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'draft',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaign_locations (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
  location_id INTEGER REFERENCES locations(id),
  pickup_date DATE NOT NULL,
  UNIQUE(campaign_id, location_id)
);

CREATE TABLE IF NOT EXISTS campaign_products (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  UNIQUE(campaign_id, product_id)
);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_campaigns" ON campaigns FOR ALL USING (true);
CREATE POLICY "public_campaign_locations" ON campaign_locations FOR ALL USING (true);
CREATE POLICY "public_campaign_products" ON campaign_products FOR ALL USING (true);
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS template TEXT DEFAULT 'standard';
