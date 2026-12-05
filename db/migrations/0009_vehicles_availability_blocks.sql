-- Up Migration
-- Dealer blackouts. Overlap with bookings is checked by the service under a vehicle
-- row lock (different table); overlap between blackouts is enforced here.
CREATE TABLE availability_blocks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date   date NOT NULL,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT availability_blocks_dates_order CHECK (end_date >= start_date),
  CONSTRAINT availability_blocks_length CHECK (end_date - start_date + 1 <= 90),
  CONSTRAINT availability_blocks_reason_length CHECK (char_length(reason) <= 120),
  -- Inclusive range: blocks cannot share a day.
  CONSTRAINT availability_blocks_no_overlap EXCLUDE USING gist (
    vehicle_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  )
);

-- Down Migration
DROP TABLE IF EXISTS availability_blocks;
