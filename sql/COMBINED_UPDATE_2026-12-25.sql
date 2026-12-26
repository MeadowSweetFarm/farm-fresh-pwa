CREATE TABLE IF NOT EXISTS location_events (
  id BIGSERIAL PRIMARY KEY,
  location_id BIGINT NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  instructor TEXT,
  schedule_mode TEXT NOT NULL DEFAULT 'single',
  price_cents INTEGER NOT NULL DEFAULT 0,
  capacity INTEGER,
  allow_waitlist BOOLEAN NOT NULL DEFAULT false,
  max_seats_per_customer INTEGER NOT NULL DEFAULT 4,
  cutoff_at TIMESTAMPTZ,
  cancellation_policy TEXT,
  flyer_url TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS location_event_dates (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL REFERENCES location_events(id) ON DELETE CASCADE,
  event_date DATE NOT NULL,
  start_time TEXT,
  end_time TEXT,
  session_capacity INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL REFERENCES location_events(id) ON DELETE CASCADE,
  event_date_id BIGINT REFERENCES location_event_dates(id) ON DELETE SET NULL,
  location_id BIGINT NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  seats INTEGER NOT NULL DEFAULT 1,
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  service_fee_cents INTEGER NOT NULL DEFAULT 0,
  admin_fee_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  stripe_session_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'paid',
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_location_events_location_id ON location_events(location_id);
CREATE INDEX IF NOT EXISTS idx_location_event_dates_event_id ON location_event_dates(event_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_event_id ON event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_location_id ON event_registrations(location_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_customer_id ON event_registrations(customer_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_stripe_session_id ON event_registrations(stripe_session_id);

ALTER TABLE location_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_event_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS location_events_public_select ON location_events;
CREATE POLICY location_events_public_select ON location_events
  FOR SELECT TO anon, authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS location_events_service_all ON location_events;
CREATE POLICY location_events_service_all ON location_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS location_event_dates_public_select ON location_event_dates;
CREATE POLICY location_event_dates_public_select ON location_event_dates
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM location_events e
      WHERE e.id = location_event_dates.event_id
        AND e.status = 'published'
    )
  );

DROP POLICY IF EXISTS location_event_dates_service_all ON location_event_dates;
CREATE POLICY location_event_dates_service_all ON location_event_dates
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS event_registrations_service_all ON event_registrations;
CREATE POLICY event_registrations_service_all ON event_registrations
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

GRANT ALL ON TABLE location_events, location_event_dates, event_registrations TO service_role;
GRANT USAGE, SELECT ON SEQUENCE location_events_id_seq, location_event_dates_id_seq, event_registrations_id_seq TO service_role;
GRANT SELECT ON TABLE location_events, location_event_dates TO anon, authenticated;

DROP POLICY IF EXISTS ffm_pre_orders_anon_guest_insert ON public.predelivery_orders;
DROP POLICY IF EXISTS ffm_pre_orders_anon_guest_select ON public.predelivery_orders;
DROP POLICY IF EXISTS ffm_pre_orders_anon_guest_update ON public.predelivery_orders;
DROP POLICY IF EXISTS ffm_pre_items_anon_guest_insert ON public.predelivery_order_items;
DROP POLICY IF EXISTS ffm_pre_items_anon_guest_select ON public.predelivery_order_items;

GRANT SELECT, INSERT, UPDATE ON TABLE public.predelivery_orders, public.predelivery_order_items TO authenticated;
GRANT ALL ON TABLE public.predelivery_orders, public.predelivery_order_items TO service_role;
