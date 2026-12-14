-- Add suspended column to customers and vendors
ALTER TABLE customers ADD COLUMN IF NOT EXISTS suspended BOOLEAN DEFAULT FALSE;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS suspended BOOLEAN DEFAULT FALSE;

-- Index for quick filtering
CREATE INDEX IF NOT EXISTS idx_customers_suspended ON customers(suspended);
CREATE INDEX IF NOT EXISTS idx_vendors_suspended ON vendors(suspended);
